const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);

const PUBLIC_DIR = __dirname;

// Email configuration
const RECIPIENT =
  process.env.MAIL_TO || 'aontersglobal@techpriest.com.ng';

const SENDER =
  process.env.MAIL_FROM ||
  'AONTERS Global <website@techpriest.com.ng>';

// Authorized website domains
const allowedOrigins = [
  'https://aonters-portoflio.onrender.com',
  'https://techpriest.name.ng',
  'https://www.techpriest.name.ng'
];

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers
app.use(helmet({ contentSecurityPolicy: false }));

// CORS configuration
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');

    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, OPTIONS'
    );

    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Accept'
    );
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

// Request parsing
app.use(express.json({ limit: '20kb' }));

// Contact form rate limiting
const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Too many enquiries. Please try again later.'
  }
});

// Input cleaning
function clean(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

// Email validation
function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) &&
    value.length <= 254;
}

// Contact form API
app.post('/api/contact', enquiryLimiter, async (req, res) => {
  try {
    const name = clean(req.body?.name, 100);
    const email = clean(req.body?.email, 254);

    const interest =
      clean(req.body?.interest, 120) || 'General enquiry';

    const message = clean(req.body?.message, 5000);
    const website = clean(req.body?.website, 200);

    // Honeypot protection
    if (website) {
      return res.status(200).json({
        message: 'Thank you. Your enquiry has been received.'
      });
    }

    // Validate enquiry
    if (
      name.length < 2 ||
      !validEmail(email) ||
      message.length < 10
    ) {
      return res.status(400).json({
        message: 'Please provide a valid name, email and message.'
      });
    }

    // Check Resend API configuration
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

    // Send email through Resend
    const response = await fetch(
      'https://api.resend.com/emails',
      {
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
      }
    );

    let result = {};

    try {
      result = await response.json();
    } catch {
      result = {};
    }

    // Handle Resend errors
    if (!response.ok) {
      console.error(
        'Resend delivery error:',
        response.status,
        result.message || result.name || 'Unknown error'
      );

      return res.status(503).json({
        message: 'We could not deliver your enquiry right now. Please try again later.'
      });
    }

    console.log(
      'AONTERS enquiry successfully submitted:',
      result.id || 'ID unavailable'
    );

    return res.status(200).json({
      message: 'Thank you. Your enquiry has been sent to AONTERS Global Services. We will respond through your email address.'
    });

  } catch (error) {
    console.error('Contact form error:', error.message);

    return res.status(503).json({
      message: 'We could not deliver your enquiry right now. Please try again later or email aontersglobal@techpriest.com.ng directly.'
    });
  }
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'AONTERS website API',
    email: 'Resend API'
  });
});

// Serve website files
app.use(express.static(PUBLIC_DIR, {
  extensions: ['html'],
  maxAge: '1h'
}));

// Website fallback
app.use((_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`AONTERS website listening on port ${PORT}`);
});