# AONTERS AISES — deployment and integration guide

This version inserts the customer chat widget into the supplied website pages and adds the AISES API routes to the existing Express server. It preserves the existing `/api/contact` endpoint and Resend contact-form flow.

## Hosting layout
- **GitHub Pages (free):** website pages, chat widget assets and the staff dashboard static files.
- **Render:** existing Node.js/Express backend, AI API calls and support endpoints.
- **PostgreSQL:** customer profiles, consent records, chat sessions, messages, tickets and resolution reports.

GitHub Pages cannot run Node.js or host the database. Do not upload API keys or `.env` to the GitHub repository.

## 1. Review the integrated files
- `assets/aonters-chatbot.js` and `assets/aonters-chatbot.css` — public widget.
- `chatbot/chatbot.js` — Express AI/support routes.
- `db/schema.sql` — PostgreSQL tables.
- `knowledge/aonters-knowledge.md` — starter company knowledge. Management must review and expand this before launch.
- `support-desk/` — staff dashboard.
- `server.js` — existing backend with AISES mounted while preserving `/api/contact`.

The widget currently points to the Render service URL already present in the supplied website code: `https://aonters-portoflio.onrender.com`. Confirm that this remains the correct deployed service URL.

## 2. PostgreSQL setup
Create a PostgreSQL database with your chosen provider. Open its SQL editor and run the complete `db/schema.sql` file once. Save the database connection string securely.

## 3. Render dependencies
The integrated `package.json` now includes `pg`. In the backend project run `npm install` and commit both `package.json` and `package-lock.json` if the repository uses a lockfile.

## 4. Render environment variables
In Render Dashboard → Web Service → Environment, configure:

```env
DATABASE_URL=YOUR_POSTGRES_CONNECTION_STRING
PGSSLMODE=require
ALLOWED_ORIGINS=https://aondona-2004.github.io,https://techpriest.name.ng,https://www.techpriest.name.ng
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-2.5-flash
OPENAI_API_KEY=YOUR_OPENAI_API_KEY
OPENAI_MODEL=gpt-5-mini
AI_PRIMARY_PROVIDER=gemini
AI_FALLBACK_PROVIDER=openai
AI_ENABLE_FALLBACK=true
ADMIN_API_KEY=YOUR_LONG_RANDOM_SECRET
AI_CONSENT_VERSION=2026-12-v1
AI_KNOWLEDGE_PATH=knowledge/aonters-knowledge.md
RESEND_API_KEY=YOUR_RESEND_API_KEY
MAIL_TO=support@techpriest.com.ng
MAIL_FROM=AONTERS Support <website@techpriest.com.ng>
```

The supplied repository is `Aondona-2004/aonters-global` on branch `update-portfolio`. The GitHub Pages origin is `https://aondona-2004.github.io`; the project path, if present, is not part of the origin. The supplied archive CNAME currently says `techpriest.name.ng`, so this guide preserves that domain. Keep `ALLOWED_ORIGINS` comma-separated, with no paths or trailing slashes. The project history also contains a later mention of `techpriest.com.ng`; confirm which domain is actually active before changing the CNAME or DNS.

If OpenAI is not configured yet, set `AI_ENABLE_FALLBACK=false` until its API key is ready. Gemini and OpenAI API billing are separate from ChatGPT and Gemini consumer subscriptions.

Generate an admin key locally using Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Use the same generated value as `ADMIN_API_KEY` in Render. Do not put it in GitHub files.

## 5. Verify the CORS origin
`server.js` reads `ALLOWED_ORIGINS` and allows `X-Admin-Key` for the staff dashboard. The origin must exactly match the browser address of your GitHub Pages site. If the website is also opened through your custom domain, include both the GitHub Pages origin and custom domain origins.

## 6. Publish on GitHub Pages
Upload/commit the contents of this project folder to the repository configured for GitHub Pages. Keep the `assets/`, `support-desk/`, `chatbot/`, `db/` and `knowledge/` paths intact. The GitHub Pages website serves the public widget and dashboard; the backend files are present in the repository for Render deployment but do not execute on GitHub Pages.

The chatbot widget script has already been inserted before `</body>` in the site's HTML pages. If you later add a new page, include:

```html
<script src="assets/aonters-chatbot.js" data-api="https://aonters-portoflio.onrender.com" defer></script>
```

Update the `data-api` value if your Render service URL changes.

## 7. Deploy backend on Render
Connect the same GitHub repository to your existing Render web service. Ensure the service root directory is the repository root (the folder containing `package.json` and `server.js`). Use:

- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/api/health`

If your GitHub repository contains the website inside a subfolder rather than at repository root, set Render's Root Directory to that subfolder. Do not deploy the parent directory by mistake.

## 8. Staff dashboard
Open `https://YOUR-GITHUB-USERNAME.github.io/YOUR-PROJECT-PATH/support-desk/` (or the matching custom-domain path). Enter the Render API URL and the `ADMIN_API_KEY` value. The key is entered at runtime and is not embedded in the published JavaScript. Restrict distribution of the dashboard URL and key to authorised staff.

This first version uses one shared staff API key. Before multiple staff members use it operationally, upgrade to individual staff accounts, roles, secure sessions and audit logs.

## 9. Available API routes
- `POST /api/ai/chat` — starts or continues a support session, stores customer and messages, and creates a case reference.
- `POST /api/ai/resolve` — records whether the customer says the issue is solved and generates a resolution report from the conversation.
- `GET /api/ai/admin/tickets` — staff ticket list (requires `x-admin-key`).
- `GET /api/ai/admin/tickets/:reference` — full case conversation and resolution record (requires `x-admin-key`).
- Existing `POST /api/contact` remains in place.

## 10. Test before announcing the chatbot
1. Check `GET https://YOUR-RENDER-SERVICE.onrender.com/api/health`.
2. Confirm Render logs show the backend started without module or database errors.
3. Confirm PostgreSQL contains the tables from `db/schema.sql`.
4. Open the GitHub Pages website and check that the chat button appears.
5. Submit a test name, email and consent, then ask a question.
6. Confirm a reply and support reference are returned.
7. Check the `customers`, `chat_sessions`, `chat_messages` and `support_tickets` tables.
8. Open the staff dashboard and inspect the test case.
9. Test the human-support request and confirm an escalation email is accepted by Resend.
10. Test the resolution buttons and confirm the report appears in the dashboard.
11. Test mobile layout, invalid emails, denied consent, network failure and browser refresh.

## 11. Production limitations to address
- The first knowledge engine uses the approved Markdown knowledge file, not semantic search across uploaded manuals. Document ingestion and vector retrieval are a later stage.
- The dashboard uses a shared API key, not a full user identity and role system.
- Escalation email notification is attempted through Resend; a successful provider response means the provider accepted the request, not that a human has read it.
- AI-generated resolution reports must be reviewed by staff. Customer confirmation is recorded separately from staff approval.
- Before scaling, add individual staff authentication, audit logs, data-retention/deletion workflows, monitoring, abuse controls and stronger operational security.
- Review the privacy notice and actual data-processing practices before collecting real customer information.
