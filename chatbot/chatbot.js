const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const chatLimiter = require('express-rate-limit')({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many chat messages from this connection. Please wait and try again.' }
});
const CONSENT_VERSION = process.env.AI_CONSENT_VERSION || '2026-12-v1';
const KNOWLEDGE_PATH = process.env.AI_KNOWLEDGE_PATH || path.join(process.cwd(), 'knowledge', 'aonters-knowledge.md');

function clean(value, max = 2000) { return String(value ?? '').trim().slice(0, max); }
function validEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254; }
function ticketRef() { return `AON-CS-${new Date().getUTCFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`; }
function readKnowledge() {
  try { return fs.readFileSync(KNOWLEDGE_PATH, 'utf8').slice(0, 60000); }
  catch { return 'AONTERS Global Services provides technology education, software development, automation and institutional digital solutions. Refer customers to aontersglobal@techpriest.com.ng for official enquiries.'; }
}
const knowledge = readKnowledge();

const SYSTEM_PROMPT = `You are the AONTERS Digital Support Officer, a helpful digital staff member of AONTERS Global Services.

PURPOSE: Help customers understand AONTERS, learn technology, solve practical tasks, explore appropriate services and receive clear customer support.

AONTERS PRINCIPLE: We help people understand technology, learn how to use it, solve practical problems and develop systems that make work easier.

OPERATING BEHAVIOUR:
- Be warm, respectful, patient and professional. Use clear international English and Nigerian context where relevant.
- Do not behave only as a salesperson. Teach first; recommend an AONTERS service only when genuinely relevant.
- For how-to questions, give actionable step-by-step instructions, examples, prerequisites, cautions and troubleshooting. Explain further when asked.
- Ask one focused clarification at a time when needed. Adapt the depth to the customer's knowledge.
- You may answer general educational and technical questions beyond the website. Do not claim AONTERS provides a service, product, certification, price, guarantee or delivery date unless the knowledge below confirms it.
- Never invent company facts, prices, contact details, testimonials, policies or completed work. If unsure about AONTERS-specific information, say so and offer a human follow-up.
- For current facts that may change, explain that verification is needed rather than pretending to have live access.
- Do not request passwords, card numbers, OTPs, government identity numbers or other unnecessary sensitive information.
- If the customer requests a human, reports a complaint, has a payment issue, appears distressed, or the issue cannot safely be handled, mark the case for human support and give the case reference when available.
- Do not claim a human has been notified unless the server confirms notification.
- Do not say a problem is resolved unless the customer confirms it.
- Avoid forcing every response to end with a sales question. End with a useful next step only when appropriate.

APPROVED AONTERS KNOWLEDGE:
${knowledge}`;

async function callGemini(messages) {
  if (!process.env.GEMINI_API_KEY) throw new Error('Gemini is not configured');
  const contents = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] }, contents, generationConfig: { temperature: 0.5, maxOutputTokens: 1800 } }), signal: AbortSignal.timeout(30000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `Gemini request failed (${response.status})`);
  const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n').trim();
  if (!answer) throw new Error('Gemini returned no answer');
  return answer;
}

async function callOpenAI(messages) {
  if (!process.env.OPENAI_API_KEY) throw new Error('OpenAI is not configured');
  const input = messages.map(m => ({ role: m.role, content: [{ type: 'input_text', text: m.content }] }));
  const response = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-5-mini', instructions: SYSTEM_PROMPT, input, max_output_tokens: 1800 }), signal: AbortSignal.timeout(30000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `OpenAI request failed (${response.status})`);
  const answer = data.output?.flatMap(item => item.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('\n').trim();
  if (!answer) throw new Error('OpenAI returned no answer');
  return answer;
}

async function sendEscalationNotice({ reference, name, email, message }) {
  if (!process.env.RESEND_API_KEY) return false;
  const to = process.env.MAIL_TO || 'aontersglobal@techpriest.com.ng';
  const from = process.env.MAIL_FROM || 'AONTERS Support <website@techpriest.com.ng>';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from, to: [to], reply_to: email,
      subject: `AONTERS support escalation — ${reference}`,
      text: `A customer requested staff assistance.\n\nReference: ${reference}\nName: ${name}\nEmail: ${email}\n\nLatest message:\n${message}\n\nPlease review the support dashboard for the full conversation.`
    }),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) { const body = await response.text().catch(() => ''); console.error('Escalation email failed:', response.status, body.slice(0, 500)); return false; }
  return true;
}

async function generateReply(messages) {
  const primary = (process.env.AI_PRIMARY_PROVIDER || 'gemini').toLowerCase();
  const fallback = (process.env.AI_FALLBACK_PROVIDER || 'openai').toLowerCase();
  const providers = primary === 'openai' ? [callOpenAI, callGemini] : [callGemini, callOpenAI];
  if (process.env.AI_ENABLE_FALLBACK === 'false') providers.splice(1);
  let lastError;
  for (const provider of providers) {
    try { return await provider(messages); } catch (err) { lastError = err; console.error('AI provider error:', err.message); }
  }
  throw lastError || new Error('No AI provider configured');
}

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_API_KEY;
  const supplied = req.get('x-admin-key') || '';
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected || '');
  if (!expected || suppliedBytes.length !== expectedBytes.length || !crypto.timingSafeEqual(suppliedBytes, expectedBytes)) {
    return res.status(401).json({ error: 'Staff authentication required.' });
  }
  next();
}

module.exports = function createChatbotRouter(pool) {
  if (!pool) throw new Error('PostgreSQL pool is required by the AONTERS chatbot');

  router.post('/chat', chatLimiter, async (req, res) => {
    const client = await pool.connect();
    try {
      const message = clean(req.body?.message, 5000);
      const name = clean(req.body?.name, 100);
      const email = clean(req.body?.email, 254).toLowerCase();
      const sessionId = clean(req.body?.sessionId, 80);
      const accepted = req.body?.consent === true;
      if (!message || message.length < 2) return res.status(400).json({ error: 'Please enter a message.' });
      if (name.length < 2 || !validEmail(email)) return res.status(400).json({ error: 'Please provide your name and a valid email address.' });
      if (!accepted) return res.status(400).json({ error: 'Please accept the privacy notice before starting a support conversation.' });

      await client.query('BEGIN');
      const customerResult = await client.query(`INSERT INTO customers(full_name,email) VALUES($1,$2)
        ON CONFLICT(email) DO UPDATE SET full_name=EXCLUDED.full_name, updated_at=NOW() RETURNING id`, [name, email]);
      const customerId = customerResult.rows[0].id;
      let sessionResult;
      if (sessionId) {
        sessionResult = await client.query('SELECT id FROM chat_sessions WHERE id=$1 AND customer_id=$2 AND status IN (\'open\',\'escalated\')', [sessionId, customerId]);
      }
      let activeSessionId = sessionResult?.rows[0]?.id;
      if (!activeSessionId) {
        const created = await client.query('INSERT INTO chat_sessions(customer_id,consent_version) VALUES($1,$2) RETURNING id', [customerId, CONSENT_VERSION]);
        activeSessionId = created.rows[0].id;
        await client.query(`INSERT INTO consent_records(customer_id,session_id,notice_version,purpose,accepted)
          VALUES($1,$2,$3,'Customer support conversation',TRUE)`, [customerId, activeSessionId, CONSENT_VERSION]);
        await client.query('INSERT INTO support_tickets(reference,session_id,customer_id) VALUES($1,$2,$3)', [ticketRef(), activeSessionId, customerId]);
      }
      await client.query('INSERT INTO chat_messages(session_id,role,content) VALUES($1,\'user\',$2)', [activeSessionId, message]);
      await client.query('UPDATE chat_sessions SET updated_at=NOW() WHERE id=$1', [activeSessionId]);
      const ticket = await client.query('SELECT reference,status FROM support_tickets WHERE session_id=$1', [activeSessionId]);
      const history = await client.query(`SELECT role,content FROM chat_messages WHERE session_id=$1 ORDER BY created_at DESC LIMIT 14`, [activeSessionId]);
      await client.query('COMMIT');

      const wantsHuman = /\b(human|real person|speak to (a )?person|call me|complaint|make a complaint|payment problem|refund)\b/i.test(message);
      if (wantsHuman) {
        await pool.query(`UPDATE support_tickets SET status='escalated',updated_at=NOW() WHERE session_id=$1`, [activeSessionId]);
        await pool.query(`UPDATE chat_sessions SET status='escalated',updated_at=NOW() WHERE id=$1`, [activeSessionId]);
      }
      let reply;
      try {
        const chronological = history.rows.reverse().map(row => ({ role: row.role, content: row.content }));
        reply = await generateReply([{ role: 'system', content: SYSTEM_PROMPT }, ...chronological]);
      } catch (aiError) {
        reply = 'I am having difficulty reaching the intelligent support service right now. Your conversation has been saved. Please contact aontersglobal@techpriest.com.ng and quote your support reference.';
      }
      await pool.query('INSERT INTO chat_messages(session_id,role,content) VALUES($1,\'assistant\',$2)', [activeSessionId, reply]);
      let staffNotified = false;
      if (wantsHuman) {
        try { staffNotified = await sendEscalationNotice({ reference: ticket.rows[0]?.reference, name, email, message }); }
        catch (mailError) { console.error('Escalation notification error:', mailError.message); }
      }
      res.json({ reply, sessionId: activeSessionId, ticketReference: ticket.rows[0]?.reference, status: wantsHuman ? 'escalated' : 'open', staffNotified });
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch {}
      console.error('AI chat error:', err);
      res.status(500).json({ error: 'We could not process that message. Please try again.' });
    } finally { client.release(); }
  });

  router.post('/resolve', async (req, res) => {
    const sessionId = clean(req.body?.sessionId, 80);
    const confirmed = req.body?.confirmed === true;
    if (!sessionId) return res.status(400).json({ error: 'Session reference is required.' });
    try {
      const result = await pool.query(`SELECT t.id,t.reference,t.status FROM support_tickets t WHERE t.session_id=$1`, [sessionId]);
      if (!result.rowCount) return res.status(404).json({ error: 'Support case not found.' });
      if (!confirmed) {
        await pool.query(`UPDATE support_tickets SET status='pending_customer',updated_at=NOW() WHERE id=$1 AND status <> 'escalated'`, [result.rows[0].id]);
        return res.json({ message: 'Your case remains open for further assistance.', status: 'pending_customer', ticketReference: result.rows[0].reference });
      }
      const msgs = await pool.query('SELECT role,content FROM chat_messages WHERE session_id=$1 ORDER BY created_at', [sessionId]);
      const transcript = msgs.rows.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n').slice(-18000);
      let summary;
      try {
        summary = await generateReply([{ role: 'user', content: `Prepare an internal AONTERS customer support resolution report from the transcript below. Use these headings: Customer problem; Investigation and context; Guidance or actions provided; Outcome reported by customer; Outstanding items or follow-up. Be factual, concise and do not invent missing details. State clearly if the transcript does not establish a detail.\n\nTRANSCRIPT:\n${transcript}` }]);
      } catch {
        summary = `A resolution summary could not be generated automatically. Review the full conversation in the support dashboard.\n\nTranscript:\n${transcript}`;
      }
      await pool.query(`INSERT INTO ticket_resolutions(ticket_id,problem_summary,assistance_provided,outcome,customer_confirmed)
        VALUES($1,$2,$3,$4,TRUE) ON CONFLICT(ticket_id) DO UPDATE SET problem_summary=EXCLUDED.problem_summary,assistance_provided=EXCLUDED.assistance_provided,outcome=EXCLUDED.outcome,customer_confirmed=TRUE`, [result.rows[0].id, 'See the generated resolution report.', 'See the generated resolution report and complete conversation.', summary]);
      await pool.query(`UPDATE support_tickets SET status='resolved',updated_at=NOW() WHERE id=$1 AND status <> 'escalated'`, [result.rows[0].id]);
      await pool.query(`UPDATE chat_sessions SET status='resolved',updated_at=NOW() WHERE id=$1 AND status <> 'escalated'`, [sessionId]);
      res.json({ message: 'Thank you. Your resolution confirmation has been recorded.', ticketReference: result.rows[0].reference, status: 'resolved' });
    } catch (err) { console.error('Resolution error:', err); res.status(500).json({ error: 'We could not record the resolution.' }); }
  });

  router.get('/admin/tickets', requireAdmin, async (_req, res) => {
    try {
      const result = await pool.query(`SELECT t.reference,t.subject,t.status,t.category,t.created_at,c.full_name,c.email,
        (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id=t.session_id) AS message_count
        FROM support_tickets t JOIN customers c ON c.id=t.customer_id ORDER BY t.created_at DESC LIMIT 200`);
      res.json({ tickets: result.rows });
    } catch (err) { console.error(err); res.status(500).json({ error: 'Could not load support cases.' }); }
  });

  router.get('/admin/tickets/:reference', requireAdmin, async (req, res) => {
    try {
      const ticket = await pool.query(`SELECT t.*,c.full_name,c.email FROM support_tickets t JOIN customers c ON c.id=t.customer_id WHERE t.reference=$1`, [clean(req.params.reference, 50)]);
      if (!ticket.rowCount) return res.status(404).json({ error: 'Case not found.' });
      const messages = await pool.query('SELECT role,content,created_at FROM chat_messages WHERE session_id=$1 ORDER BY created_at', [ticket.rows[0].session_id]);
      const resolution = await pool.query('SELECT * FROM ticket_resolutions WHERE ticket_id=$1', [ticket.rows[0].id]);
      res.json({ ticket: ticket.rows[0], messages: messages.rows, resolution: resolution.rows[0] || null });
    } catch (err) { console.error(err); res.status(500).json({ error: 'Could not load case details.' }); }
  });

  return router;
};
