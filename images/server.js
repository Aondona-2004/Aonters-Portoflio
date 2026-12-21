const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const path = require('path');
const { Pool } = require('pg');
const createChatbotRouter = require('./chatbot/chatbot');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = __dirname;

// Email configuration
const RECIPIENT = process.env.MAIL_TO || 'aontersglobal@techpriest.com.ng';
const SENDER = process.env.MAIL_FROM || 'AONTERS Global <website@techpriest.com.ng>';

// Authorized website domains - http + https both allowed
const allowedOrigins = [
  'https://aonters-portoflio.onrender.com',
  'http://aonters-portoflio.onrender.com',
  'https://techpriest.name.ng',
  'http://techpriest.name.ng',
  'https://www.techpriest.name.ng',
  'http://www.techpriest.name.ng',
  'https://techpriest.com.ng',
  'https://www.techpriest.com.ng',
  ...(process.env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean)
];

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet({ contentSecurityPolicy: false }));

// CORS - must run BEFORE all routes
app.use((req, res, next) => {
  const origin = req.headers.origin;
  console.log('REQUEST:', req.method, req.url, 'ORIGIN:', origin);

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Admin-Key');
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json({ limit: '20kb' }));

// AONTERS Intelligent Support & Engagement System (AISES)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});
app.use('/api/ai', createChatbotRouter(pool));

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20, // increased so testing does not block you
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many enquiries. Please try again later.' }
});

function clean(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

app.post('/api/contact', enquiryLimiter, async (req, res) => {
  try {
    console.log('CONTACT BODY KEYS:', Object.keys(req.body || {}));
    console.log('CONTACT BODY:', req.body);

    const name = clean(req.body?.name, 100);
    const email = clean(req.body?.email, 254);
    // Accept different field names from GitHub vs Render forms
    const interest = clean(req.body?.interest || req.body?.subject || req.body?.service || req.body?.topic, 120) || 'General enquiry';
    const message = clean(req.body?.message || req.body?.enquiry || req.body?.details || req.body?.content, 5000);
    const website = clean(req.body?.website, 200);

    // Honeypot - only if hidden field is filled
    if (website) {
      return res.status(200).json({ message: 'Thank you. Your enquiry has been received.' });
    }

    if (name.length < 2 || !validEmail(email) || message.length < 10) {
      console.log('VALIDATION FAILED:', { nameLen: name.length, email, msgLen: message.length });
      return res.status(400).json({ message: 'Please provide a valid name, email and message.' });
    }

    if (!process.env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY is missing.');
    }

    const subject = `AONTERS Website Enquiry — ${interest}`;
    const text = [
      'A new enquiry was submitted through the AONTERS website.',
      '',
      `Name: ${name}`,
      `Email: ${email}`,
      `Enquiry: ${interest}`,
      '',
      'Message:',
      message
    ].join('\n');

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: SENDER,
        to: [RECIPIENT],
        reply_to: email,
        subject,
        text
      }),
      signal: AbortSignal.timeout(20000)
    });

    let result = {};
    try { result = await response.json(); } catch { result = {}; }

    if (!response.ok) {
      console.error('Resend delivery error:', response.status, result.message || result.name || 'Unknown error');
      return res.status(503).json({ message: 'We could not deliver your enquiry right now. Please try again later.' });
    }

    console.log('AONTERS enquiry successfully submitted:', result.id || 'ID unavailable');
    return res.status(200).json({ message: 'Thank you. Your enquiry has been sent to AONTERS Global Services. We will respond through your email address.' });

  } catch (error) {
    console.error('Contact form error:', error.message);
    return res.status(503).json({ message: 'We could not deliver your enquiry right now. Please try again later or email aontersglobal@techpriest.com.ng directly.' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'AONTERS website API', email: 'Resend API' });
});

app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: '1h' }));

app.use((_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`AONTERS website listening on port ${PORT}`);
});