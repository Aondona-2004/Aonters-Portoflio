
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);

const PUBLIC_DIR = __dirname;

const RECIPIENT =
  process.env.MAIL_TO || 'aontersglobal@techpriest.com.ng';

const SENDER =
  process.env.MAIL_FROM ||
  'AONTERS Global <website@techpriest.com.ng>';

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '20kb' }));

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Too many enquiries. Please try again later.'
  }
});

function clean(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) &&
    value.length <= 254;
}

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

    if (
      name.length < 2 ||
      !validEmail(email) ||
      message.length < 10
    ) {
      return res.status(400).json({
        message: 'Please provide a valid name, email and message.'
      });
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

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'AONTERS website API',
    email: 'Resend API'
  });
});

app.use(express.static(PUBLIC_DIR, {
  extensions: ['html'],
  maxAge: '1h'
}));

app.use((_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`AONTERS website listening on port ${PORT}`);
});
