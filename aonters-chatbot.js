(() => {
  const script = document.currentScript;
  const API_BASE = (script?.dataset.api || 'https://aonters-portoflio.onrender.com').replace(/\/$/, '');
  const root = document.createElement('div');
  root.id = 'aonters-ai-chat';
  root.innerHTML = `
    <button class="aonters-chat-launch" type="button" aria-label="Open AONTERS support chat">Chat with AONTERS <span>✦</span></button>
    <section class="aonters-chat-panel" aria-label="AONTERS digital support" hidden>
      <header class="aonters-chat-head"><div><strong>AONTERS Digital Support</strong><small>Learning · Technology · Customer assistance</small></div><button type="button" class="aonters-chat-close" aria-label="Close chat">×</button></header>
      <div class="aonters-chat-body">
        <div class="aonters-chat-intro">Welcome to AONTERS Global Services. Tell us what you would like to learn, understand or solve. Our digital support officer can guide you step by step.</div>
        <form class="aonters-chat-identify">
          <label>Your name<input name="name" autocomplete="name" maxlength="100" required placeholder="Full name"></label>
          <label>Email address<input name="email" type="email" autocomplete="email" maxlength="254" required placeholder="you@example.com"></label>
          <label class="aonters-chat-consent"><input type="checkbox" name="consent" required><span>I agree that AONTERS may use my details and this conversation to respond to my support request. See our <a href="privacy.html" target="_blank" rel="noopener">Privacy Notice</a>.</span></label>
          <button type="submit">Start conversation</button>
        </form>
        <div class="aonters-chat-thread" aria-live="polite" hidden></div>
        <div class="aonters-chat-ticket" hidden></div>
      </div>
      <form class="aonters-chat-compose" hidden><textarea name="message" rows="2" maxlength="5000" required placeholder="Write your question..."></textarea><button type="submit" aria-label="Send message">Send</button></form>
    </section>`;
  document.body.appendChild(root);
  const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = new URL('aonters-chatbot.css', script.src).href; document.head.appendChild(style);
  const $ = s => root.querySelector(s);
  const launch = $('.aonters-chat-launch'), panel = $('.aonters-chat-panel'), close = $('.aonters-chat-close');
  const identify = $('.aonters-chat-identify'), thread = $('.aonters-chat-thread'), compose = $('.aonters-chat-compose'), ticket = $('.aonters-chat-ticket');
  let customer = null, sessionId = null, busy = false;
  function open() { panel.hidden = false; launch.hidden = true; }
  function shut() { panel.hidden = true; launch.hidden = false; }
  function bubble(role, text) { const el = document.createElement('div'); el.className = `aonters-chat-message ${role}`; el.textContent = text; thread.appendChild(el); thread.scrollTop = thread.scrollHeight; }
  function setBusy(value) { busy = value; compose.querySelector('button').disabled = value; compose.querySelector('textarea').disabled = value; }
  async function post(path, body) {
    const response = await fetch(`${API_BASE}/api/ai${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The support service is temporarily unavailable.');
    return data;
  }
  launch.addEventListener('click', open); close.addEventListener('click', shut);
  identify.addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    const form = new FormData(identify); customer = { name: form.get('name'), email: form.get('email'), consent: form.get('consent') === 'on' };
    identify.querySelector('button').disabled = true;
    identify.hidden = true; thread.hidden = false; compose.hidden = false;
    bubble('assistant', `Thank you, ${customer.name}. Your support conversation is ready. What would you like help with?`);
    ticket.hidden = false; ticket.textContent = 'A support reference will be created with your first message.';
    compose.querySelector('textarea').focus();
    identify.querySelector('button').disabled = false;
  });
  compose.addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    const field = compose.querySelector('textarea'), message = field.value.trim(); if (!message) return;
    bubble('user', message); field.value = ''; setBusy(true); bubble('assistant', 'AONTERS is preparing a response…');
    const pending = thread.lastElementChild;
    try {
      const result = await post('/chat', { ...customer, sessionId, message });
      pending.textContent = result.reply; sessionId = result.sessionId;
      ticket.textContent = `Support reference: ${result.ticketReference} · Status: ${result.status}`;
      if (result.status === 'escalated') ticket.textContent += result.staffNotified ? ' · Support team notification sent.' : ' · Awaiting staff review; notification could not be confirmed.';
      if (!thread.querySelector('.aonters-chat-resolution')) {
        const actions = document.createElement('div'); actions.className = 'aonters-chat-resolution';
        const solved = document.createElement('button'); solved.type = 'button'; solved.textContent = 'This solved my issue';
        const unsolved = document.createElement('button'); unsolved.type = 'button'; unsolved.textContent = 'I still need help';
        solved.addEventListener('click', () => resolve(true)); unsolved.addEventListener('click', () => resolve(false));
        actions.append(solved, unsolved); thread.appendChild(actions);
      }
    } catch (error) { pending.textContent = error.message; }
    finally { setBusy(false); thread.scrollTop = thread.scrollHeight; field.focus(); }
  });
  async function resolve(confirmed) {
    if (!sessionId) { bubble('assistant', 'Please send your first message before closing a support case.'); return; }
    try { const result = await post('/resolve', { sessionId, confirmed }); bubble('assistant', result.message); ticket.textContent = `Support reference: ${result.ticketReference} · Status: ${result.status}`; }
    catch (error) { bubble('assistant', error.message); }
  }
})();
