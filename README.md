# ProofRun — The Seatbelt for AI Work

ProofRun is an intelligent pre-execution verification and risk-routing control plane for AI-automated enterprise workflows across **Invoice-to-Payment**, **Customer Refunds**, **Customer Support Replies**, and **CRM Updates**.

---

## Problem and Solution

### The Problem
Autonomous AI agents dramatically speed up back-office operations, yet deploying them directly against financial, customer, and CRM systems introduces critical operational risk: hallucinated delivery dates, duplicate refund or invoice payouts, unapproved discounts, altered vendor bank details, and corrupted revenue forecasts. Manual line-by-line auditing removes those risks but erases the speed gains of automation.

### The Solution
ProofRun acts as an intelligent verification layer between **AI extraction/drafting** and **live execution**:
- **Intelligent Systems**: Breaks every AI proposal into atomic checkable claims verified deterministically against live database records (Purchase Orders, Vendor Master, Order DB, Knowledge Base, CRM Pipeline) and policy constraints.
- **Automation & Workflow Optimization**: Scores every action from `0–100` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) and routes automatically: safe compliant actions execute without friction, uncertain cases pause with inline evidence in a role-enforced human review queue, and critical policy breaches hard-block before impact.
- **Productivity & Auditability**: Cuts manual review turnaround to minutes while preserving chronological immutable audit trails and signed webhooks across every team action.

---

## Architecture Diagram

```mermaid
flowchart LR
    A[AI Agent / Client App / User Upload] --> B[ProofRun API & Extraction Layer]
    B --> C[Claim Decomposition Engine]
    C --> D{Deterministic + Semantic Policy Validator}
    D --> E[Vendor Master / POs / Order DB / KB / CRM]
    D --> F[0–100 Risk Scoring & Routing]
    F -->|Score < 31 & All Pass| G[Auto-Approve / Send / Apply]
    F -->|Risky / Above Limit| H[Human Review Queue]
    F -->|Duplicate / Fraud / Breach| I[Blocked + Alert]
    H -->|Role-Gated Decision| G
    G --> J[Immutable Audit Trail + Webhook]
    I --> J
```

---

## Core Modules & Pages

| Module | Dashboard | Review Queue | Intake Workspace |
| --- | --- | --- | --- |
| **Invoice Guard** | `/` | `/reviews` | `/upload` |
| **Refund Guard** | `/refunds` | `/refunds/reviews` | `/refunds/new` |
| **Reply Guard** | `/replies` | `/replies/reviews` | `/replies/new` |
| **CRM Update Guard** | `/crm` | `/crm/reviews` | `/crm/new` |
| **SaaS Gateway & Policy** | `/portal` | `/portal/simulator` | `/settings` |

---

## Environment Variables

Copy `.env.example` to `.env` before running locally or deploying:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | MongoDB Atlas connection string (`mongodb+srv://...`) |
| `SESSION_SECRET` | Yes | HMAC signing secret for `proofrun_session` cookies |
| `GROQ_API_KEY` | No | Groq LLM key (falls back to built-in rule extraction if omitted) |
| `OPENAI_API_KEY` | No | Optional OpenAI API key for extraction/verification |
| `GEMINI_API_KEY` | No | Optional Google Gemini API key |
| `BACKEND_URL` | Frontend only | Render backend URL when deploying Vercel frontend proxy |

---

## Local Setup

```bash
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Visit `http://localhost:3000/register` to onboard a company workspace, subscribe to guard modules, and generate API keys.

---

## Testing

ProofRun includes unit tests for every validation and risk-scoring engine, API route handler tests, React Testing Library component tests, Playwright end-to-end tests across all 4 guard modules, and automated WCAG 2.1 AA accessibility checks via `@axe-core/playwright`.

### Commands

```bash
npm test              # Run Vitest unit, API, and component tests once
npm run test:watch    # Run Vitest in interactive watch mode
npm run test:coverage # Run Vitest with V8 coverage report on services
npm run test:e2e      # Run Playwright E2E workflows and WCAG 2.1 AA axe audit
npm run lint          # Run ESLint + jsx-a11y strict accessibility checks
npm run format:check  # Verify Prettier formatting across src and tests
npx tsc --noEmit      # Run strict TypeScript type-checking
```

### Coverage Summary (`src/lib/services/`)

- **Test Files**: 11 passed (`tests/unit/*`, `tests/api/*`, `tests/components/ui-components.test.tsx`)
- **Total Tests**: 61 passed (plus Playwright E2E tests for Safe / Review / Blocked flows and WCAG 2.1 AA across 25 routes)
- **Service Coverage**: **82.53%** Statements · **71.14%** Branches · **86.18%** Functions · **84.51%** Lines

---

## Security & Accessibility

- **WCAG 2.1 AA**: Strict `eslint-plugin-jsx-a11y`, icon + text status badges, skip navigation link, semantic landmarks (`header`, `nav`, `main`, `footer`), table `<caption>` + `<th scope="col">`, `aria-live` announcements, focus trapping, and 0 violations in `@axe-core/playwright` across 25 routes.
- **Security Hardening**: Zod schema validation across all JSON and multipart mutation APIs, strict role-based access control (`FINANCE_REVIEWER`, `SUPPORT_AGENT`, `SUPPORT_LEAD`, `FINANCE_MANAGER`, `COMPLIANCE_OFFICER`, `SALES_REPRESENTATIVE`, `SALES_MANAGER`, `SALES_DIRECTOR`, `ADMIN`), authenticated tenant-isolated file streaming (`/api/files/[...path]`), sliding-window rate limiting on auth/upload/AI routes, upload MIME/filename sanitization, and HTTP security headers (`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).

---

## Project Structure

```text
├── .github/workflows/ci.yml   # GitHub Actions CI (lint, type-check, Vitest, Playwright, build)
├── prisma/schema.prisma       # MongoDB Prisma schema + composite indexes
├── src/
│   ├── app/                   # Next.js App Router pages and REST API routes
│   ├── components/            # UI components, dynamic charts, AppShell, pipeline steppers
│   └── lib/
│       ├── cache.ts           # Short-TTL dashboard aggregation cache + invalidation
│       ├── rate-limit.ts      # Sliding-window rate limiter for auth, upload, AI routes
│       ├── services/          # Validation, risk scoring, pipelines, audit loggers
│       └── shared/            # Deduplicated risk, pagination, upload constants, API responses
└── tests/
    ├── unit/                  # Service unit tests across Invoice, Refund, Reply, CRM, SaaS
    ├── api/                   # Route handler authorization & contract tests
    ├── components/            # React Testing Library component tests
    └── e2e/                   # Playwright module workflows + @axe-core/playwright WCAG 2.1 AA tests
```
