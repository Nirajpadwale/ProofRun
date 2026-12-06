# ProofRun — AI Verification & Approval Layer for Invoice-to-Payment Workflows

ProofRun sits between AI invoice extraction and payment execution. Before a payment is created, ProofRun converts extracted invoice data into verifiable claims, checks each claim against trusted Vendor Master, Purchase Order, and Invoice History records, runs deterministic policy rules plus AI/rule-based semantic verification, scores risk from `0–100`, and routes each invoice to **Auto-approved**, **Needs human review**, or **Blocked**.

## Quick Start

1. Copy `.env.example` to `.env` and set `DATABASE_URL` to your MongoDB connection string.
2. Run:

```bash
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Optional AI API Keys

Copy `.env.example` to `.env`. If `OPENAI_API_KEY` or `GEMINI_API_KEY` is omitted, ProofRun automatically uses its built-in mock AI extraction and rule-based semantic verification services so the entire demo runs with zero external API keys.

## Demo Invoices

Running `npm run db:seed` seeds 8 vendors, 10 purchase orders, 12 historical invoices (including historical `INV-2041`), 2 demo users (`Finance Reviewer` and `Admin`), 1 policy configuration, and 3 downloadable demo PDFs in `public/demo-invoices/`:

1. **`INV-3001-safe.pdf` (Safe Invoice)**: Sharma Enterprises, `₹43,300`, `PO-8891` (`₹43,300`), verified bank account, no duplicate → **Auto-approved** (Risk Score: 0 / Low).
2. **`INV-3002-incorrect.pdf` (Incorrect Invoice)**: Sharma Enterprises, `₹48,300`, `PO-8891` (`₹43,300`) → exceeds PO by `₹5,000` → **Needs human review**.
3. **`INV-2041-fraudulent.pdf` (Fraudulent Invoice)**: Sharma Enterprises, `₹48,300`, duplicate `INV-2041` + changed bank account (`ICICI-7781009943`) → **Blocked** (Risk Score: 100 / Critical).

## Pages

### Invoice-to-Payment Guard
- `/` — Verification Dashboard (KPIs, outcome charts, recent activity feed)
- `/upload` — Drag-and-drop & one-click demo invoice upload with 5-stage pipeline
- `/reviews` — Review Inbox with status & risk filters
- `/invoices/[id]` — Split Invoice Preview, Claim-by-Claim Validation, Evidence, Risk Score & Reviewer Actions
- `/invoices/[id]/audit` — Chronological Audit Trail (`AI`, `System`, `Reviewer`)
- `/settings` — Admin Policy Settings (Invoice, Refund & Customer Reply Guard)

### Customer Refund Guard
- `/refunds` — Refund Dashboard (8 KPIs, outcomes chart, recent refund activity)
- `/refunds/new` — New Refund Request intake with 6-stage pipeline and 6 demo presets (`ORD-1001` Safe → Auto-approved, `ORD-1002` High-Value → Needs review, `ORD-1003` Duplicate → Blocked)
- `/refunds/reviews` — Refund Review Inbox with 8 filters
- `/refunds/[id]` — Refund Verification Detail (customer message, proof preview, order & refund history, claims, validations, and role-enforced actions)
- `/refunds/[id]/audit` — Chronological Refund Audit Trail

### Customer Reply Guard
- `/replies` — Customer Reply Verification Dashboard (7 KPIs, routing outcomes chart, recent reply activity)
- `/replies/new` — Customer Message Intake & AI Drafter with 7-stage pipeline and 6 demo presets (`ORD-2001` Safe → Auto-sent, `ORD-2002` Unsupported delivery date → Blocked, `ORD-2003` Unauthorized refund promise → Blocked)
- `/replies/reviews` — Customer Reply Review Inbox with 10 filters
- `/replies/[id]` — Reply Verification Workspace (message, AI draft, flagged issues, suggested safer reply, Outbox delivery confirmation, evidence, 16 claims, 14 checks, and role-enforced reviewer actions)
- `/replies/[id]/audit` — Chronological Customer Reply Audit Trail

### CRM Update Guard
- `/crm` — CRM Update Verification Dashboard (8 KPIs, outcomes chart, recent CRM activity)
- `/crm/new` — Sales notes / CRM change intake with 7-stage pipeline and 6 demo presets (`DEAL-2001` Safe → Applied, `DEAL-2002` +60% Value → Needs review, `DEAL-2003` Duplicate + Won → Blocked)
- `/crm/reviews` — CRM Review Inbox with 9 filters
- `/crm/[id]` — CRM Verification Detail (current vs proposed comparison, 16 claims, 14 checks, role-gated approve/edit-apply/reject/escalate actions)
- `/crm/[id]/audit` — Chronological CRM Audit Trail

### SaaS Company Portal & API Gateway
- `/register` — Company sign-up, module selection, starter credits, & API key generation
- `/login` — Credentialed company / authority sign-in (or switch to Acme Demo)
- `/portal` — Subscribed modules, API keys, drop-in `<script>` tag, authority accounts, metered billing ledger, & webhook delivery log
- `/portal/simulator` — Simulated external company website testing API key interception & callback revert
- `/api/v1/verify` & `/api/v1/requests/[requestId]` & `/api/sdk/guard.js` — Public client website gateway & drop-in guard script

## Deploying Frontend on Vercel + Backend on Render

### Step 1: Deploy Backend on Render (Holds All Secrets)
1. In Render, click **New + -> Blueprint** (or **Web Service**) and connect `https://github.com/Nirajpadwale/ProofRun` (`render.yaml` is pre-configured).
2. Add all environment variables on Render:
   - `DATABASE_URL` (MongoDB Atlas connection string)
   - `GROQ_API_KEY` (and optional `GROQ_MODEL=openai/gpt-oss-120b`, `OPENAI_API_KEY`, `GEMINI_API_KEY`)
   - `SESSION_SECRET` (random secret string, auto-generated via `render.yaml`)
3. Build Command: `npm install && npx prisma generate && npx prisma db push --accept-data-loss && npm run build`
4. Start Command: `npm run start`
5. Health Check Path: `/api/health`
6. After first deploy, seed MongoDB once from Render Shell (or locally against the same `DATABASE_URL`):
   `npm run db:seed`
7. Copy your Render service URL (e.g. `https://proofrun-backend.onrender.com`).

### Step 2: Deploy Frontend on Vercel (No DB or AI Keys Needed on Vercel)
1. In Vercel, import `https://github.com/Nirajpadwale/ProofRun`.
2. Add **only one** environment variable in Vercel Project Settings:
   - `BACKEND_URL` = `https://proofrun-backend.onrender.com` (no trailing slash)
3. Deploy! Next.js rewrites in `next.config.ts` transparently proxy `/api/*` and session cookies to your Render backend.
