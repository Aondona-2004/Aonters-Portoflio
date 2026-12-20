const express = require('express');
const nodemailer = require('nodemailer');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = __dirname;
const RECIPIENT = process.env.MAIL_TO || 'aontersglobal@techpriest.com.ng';

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '20kb' }));

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many enquiries were submitted from this connection. Please wait a little and try again.' }
});

function clean(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

function getTransport() {
  const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
  const missing = required.filter(key => !process.env[key]);
  if (missing.length) throw new Error(`SMTP server configuration is incomplete: ${missing.join(', ')}`);
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || (port === 465)).toLowerCase() === 'true';
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 20000
  });
}

app.post('/api/contact', enquiryLimiter, async (req, res) => {
  try {
    const name = clean(req.body?.name, 100);
    const email = clean(req.body?.email, 254);
    const interest = clean(req.body?.interest, 120) || 'General enquiry';
    const message = clean(req.body?.message, 5000);
    const website = clean(req.body?.website, 200);

    // Quietly accept bot submissions without sending mail.
    if (website) return res.status(200).json({ message: 'Thank you. Your enquiry has been received.' });
    if (name.length < 2 || !validEmail(email) || message.length < 10) {
      return res.status(400).json({ message: 'Please provide a valid name, email address and message of at least 10 characters.' });
    }

    const transporter = getTransport();
    const from = process.env.MAIL_FROM || process.env.SMTP_USER;
    const subject = `AONTERS website enquiry — ${interest}`;
    const text = [
      'A new enquiry was submitted through the AONTERS Global Services website.',
      '', `Name: ${name}`, `Email: ${email}`, `Enquiry: ${interest}`, '', 'Message:', message,
      '', 'This message was sent through the AONTERS website contact form.'
    ].join('\n');

    await transporter.sendMail({
      from: { name: 'AONTERS Website', address: from },
      to: RECIPIENT,
      replyTo: { name, address: email },
      subject,
      text
    });

    return res.status(200).json({ message: 'Thank you. Your enquiry has been sent to AONTERS Global Services. We will respond through the email address you provided.' });
  } catch (error) {
    // Detailed diagnostics stay in server logs; never expose credentials or provider errors to visitors.
    console.error('Contact form delivery failed:', error.message);
    return res.status(503).json({ message: 'We could not deliver your enquiry right now. Please try again later or email aontersglobal@techpriest.com.ng directly.' });
  }
});

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'AONTERS website API' }));
app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: '1h' }));
app.use((_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

app.listen(PORT, () => console.log(`AONTERS website server listening on port ${PORT}`));
