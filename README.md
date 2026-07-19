# Ledgr — AI-Powered Practice Management for Chartered Accountants

> A production-quality, full-stack SaaS workspace for Indian CAs to manage clients, compliance, documents, tasks, billing, and team — supercharged by AI agents.

**Frontend (Live):** <https://ledgr-app-mu.vercel.app>
**Repo:** <https://github.com/uranjan21/ledgr>
**Local dev:** `http://localhost:5173` (frontend) · `http://localhost:8000` (backend)

---

## What is Ledgr?

Ledgr is a practice management platform built exclusively for Chartered Accountants (CAs) in India. It replaces scattered spreadsheets, email threads, and manual reminders with a single workspace where the CA and their team can:

- Track every client's compliance obligations (GST, TDS, ITR, ROC) with auto-generated deadlines
- Manage tasks on a Notion-style Kanban/Table board with multi-assignee support
- Upload documents of any format and let AI extract, classify and summarize them
- Draft client messages (email/WhatsApp) with AI, review, and log communications
- Run multi-document consolidated analysis for complex filings
- Generate and track invoices with a formatted digital receipt
- Manage team members with 3-tier roles (Owner / Maintainer / Staff)
- Get a role-specific AI assistant grounded in the firm's real data + Indian CA law

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 18 + TypeScript + Vite |
| **UI** | styled-components + the in-repo `@ledgr/ui` design system (`packages/ledgr-ui`) + Fraunces/Archivo fonts. No Tailwind, no shadcn. |
| **State** | TanStack Query + Zustand |
| **Backend** | Python 3.11 + FastAPI |
| **ORM** | SQLModel (SQLAlchemy + Pydantic) |
| **Database** | SQLite (local dev) / PostgreSQL via Supabase (production) |
| **Auth** | FastAPI JWT (PyJWT + passlib) |
| **AI** | Anthropic Claude API (claude-sonnet-4-6 + claude-haiku-4-5) |
| **Background jobs** | APScheduler |
| **Deploy** | Vercel (frontend) · Render (backend) · Supabase (DB) |
| **CI/CD** | GitHub Actions |

---

## Features

### Core Modules

| Module | What it does |
| --- | --- |
| **Dashboard** | Role-specific daily view — Owner sees firm-wide stats + AI brief; Staff sees only their tasks |
| **Clients** | Permanent client records with PAN/GSTIN/CIN, compliance profile, history timeline |
| **Compliance** | Auto-generated deadline calendar for GST, TDS, ITR, ROC with list + calendar view |
| **Tasks** | Kanban board + Table view (Notion-style), drag-and-drop, multi-assignee, projects, tags |
| **Documents** | One per-client workspace (master-detail): required-document checklist + uploaded files, AI classification & field extraction; received files auto-tick the onboarding checklist |
| **WhatsApp** | Inbound documents land "to review" (accept/reject with auto-reply); By-client + global views; per-firm Cloud API connection set up self-serve in Settings |
| **Billing** | Invoice create / edit / delete, formatted digital receipt (PDF-ready), By-Client collections tracker, WhatsApp send + UPI link, payment tracking |
| **Admin** | Team management (add/edit/delete members, assign roles), employee profiles, payment tracker |
| **Reports** | Cross-module views over compliance, clients, tasks and invoices. Frontend-only — it aggregates the existing endpoints, there is no `reports` router |
| **Credential Manager** | Per-client government-portal logins, encrypted at rest with Fernet (`client_credentials` router + `core/crypto.py`) |
| **AI Assistant** | Role-aware chat with tool-calling, markdown rendering, Indian CA law knowledge, resizable panel |

### 5 AI Agents

| Agent | Purpose | Model |
| --- | --- | --- |
| **Daily Brief** | Morning summary of deadlines, overdue items, risks | Haiku (cheap) |
| **Document Extraction** | Classify doc type + extract structured fields + auto-create tasks for notices | Haiku → Sonnet |
| **DB Copilot** | Read-only tool-calling agent answers questions about real firm data | Sonnet |
| **Backlog Planner** | Ranks overdue work by penalty-risk (₹/day), estimates effort | Sonnet |
| **Message Drafter** | Drafts email/WhatsApp reminders for clients (CA reviews before sending) | Sonnet |

### 3-Tier Role System

| Role | Access |
| --- | --- |
| **Owner** | Full access — all pages, Admin panel, hard-delete, salary management |
| **Maintainer** | Senior staff — modify/delete documents, manage clients, see firm backlog |
| **Staff** | Employee view — their assigned tasks only, view documents, update AI fields |

### Client Communication System

- Draft email, WhatsApp, or SMS messages for clients
- Triggers: Work Done · Payment Reminder · Document Request · Custom
- AI generates a draft; CA reviews, edits, and marks as "Sent"
- Live preview shows the message exactly as it will look (green WhatsApp bubble, blue email)
- Every sent message logged in the client timeline

### Multi-Document Consolidated Analysis

- Select multiple documents from the database table (checkboxes)
- Floating "Analyze Together" toolbar appears
- State-of-purpose input: "What are you working on?"
- AI reads all selected docs together and returns:
  - Executive Summary
  - Consolidated Data Table (all extracted fields merged, with source citations)
  - Cross-document insights
  - Information checklist (available / missing / needs verification)
  - Action items ranked by priority
  - Warnings and red flags

---

## Quick Start (Local)

### Prerequisites

- Python 3.11+
- Node.js 20+
- Anthropic API key (from console.anthropic.com)

### 1. Backend

> Fastest path: `./run.sh` from the repo root does all of the below (both servers,
> venv, optional seed). The manual steps are here for when you need them.

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
# Create backend/.env with at least JWT_SECRET and ANTHROPIC_API_KEY.
# See .env.production.example for the full list of supported settings.
python3 -m uvicorn app.main:app --reload --port 8000
```

SQLite database is auto-created at `backend/cadesk.db` on first startup
(the filename still carries the old CA-Desk name — see Naming in `CLAUDE.md`).

**Seed demo data** (8 clients, tasks, compliance events, invoices). The endpoint
requires the `SEED_TOKEN` from your `backend/.env` and is disabled in production:

```bash
curl -X POST http://localhost:8000/api/seed -H "X-Seed-Token: $SEED_TOKEN"
```

### 2. Frontend

This is an npm-workspaces monorepo, and the frontend imports `@ledgr/ui` via its
**built** `dist/` — build the package first or the dev server won't resolve it:

```bash
npm install          # from the repo root
npm run build:ui     # build @ledgr/ui
npm run dev:frontend # → http://localhost:5173
```

The Vite dev proxy hardcodes `/api → http://localhost:8000`, so the backend must
run on port 8000 specifically.

### Demo Credentials

| Role | Email | Password |
| --- | --- | --- |
| Owner (CA Rajesh Sharma) | `demo@ledgr.in` | `demo1234` |
| Staff (Priya Mehta) | `priya@ledgr.in` | `staff1234` |
| Maintainer (Amit Verma) | `amit@ledgr.in` | `amit1234` |

> Source of truth is `backend/app/seed/demo_data.py` — if these ever disagree, the seed file wins.

---

## Project Structure

```text
ledgr/
├── .github/workflows/         # CI/CD pipelines
│   ├── ci.yml                 # Frontend typecheck/tests/build + backend ruff/pytest
│   ├── deploy-frontend.yml    # Auto-deploy to Vercel on main push
│   └── deploy-backend.yml     # Trigger Render redeploy on main push
│
├── frontend/
│   ├── vercel.json            # SPA rewrites + security headers
│   └── src/
│       ├── api/client.ts      # Typed fetch wrapper (no axios)
│       ├── lib/auth.ts        # Zustand auth store (clears query cache on logout)
│       ├── types/index.ts     # Shared TypeScript types
│       └── features/
│           ├── auth/          # Enterprise login/register with validation
│           ├── dashboard/     # Role-specific dashboards (owner/maintainer/staff)
│           ├── clients/       # Client list + detail page with 6 tabs
│           ├── communications/# Client messaging (email/WhatsApp/SMS)
│           ├── compliance/    # Calendar + list view + generate deadlines
│           ├── tasks/         # Kanban + Table + Backlog views
│           ├── documents/     # Database table + preview panel + multi-doc analysis
│           ├── billing/       # Invoice CRUD + formatted receipt
│           ├── admin/         # Team management + employee profiles + payment tracker
│           ├── assistant/     # Resizable AI chat panel
│           ├── settings/      # Firm profile + team + data management + audit log
│           ├── support/       # Ticket system + FAQ
│           └── legal/         # Privacy policy + terms
│
├── backend/
│   ├── requirements.txt       # 17 pure-Python packages (no C/Rust compilation)
│   ├── runtime.txt            # python-3.11.0 (Render buildpack pin)
│   ├── fly.toml               # Fly.io config (alternative deploy)
│   ├── Dockerfile             # Multi-stage Docker build
│   └── app/
│       ├── main.py            # FastAPI app + lifespan
│       ├── core/
│       │   ├── config.py      # Pydantic settings
│       │   ├── database.py    # Async SQLAlchemy engine + auto create_all
│       │   ├── security.py    # PyJWT + passlib/bcrypt
│       │   └── deps.py        # Auth + firm_id scoping + role guards
│       ├── models/            # 30 SQLModel tables
│       ├── schemas/           # Pydantic request/response schemas
│       ├── api/               # 27 FastAPI routers
│       ├── ai/                # 7 AI agent files
│       ├── services/          # Deadline engine (13 Indian compliance return types)
│       ├── jobs/              # APScheduler nightly refresh
│       └── seed/              # Demo firm with 8 clients
│
├── render.yaml                # Render service definition
├── DEPLOY.md                  # Step-by-step deployment guide
├── Pending.md                 # Active backlog
├── PROGRESS.md                # Session journal (see AGENTS.md)
├── AUDIT.md                   # Open audit findings
└── README.md                  # This file
```

---

## Indian Compliance Deadline Engine

Auto-generates recurring statutory deadlines from each client's compliance profile:

| Return | Cadence | Applicable To |
| --- | --- | --- |
| GSTR-1 | 11th of following month | GST regular/QRMP |
| GSTR-3B | 20th of following month | All GST registrants |
| GSTR-9 Annual | 31 Dec | GST registrants |
| TDS Payment | 7th (30 Apr for March) | TDS deductors |
| TDS Returns 24Q/26Q | 31 Jul / 31 Oct / 31 Jan / 31 May | TDS deductors |
| Advance Tax | 15 Jun / 15 Sep / 15 Dec / 15 Mar | ITR filers |
| ITR (non-audit) | 31 Jul | Individuals |
| ITR (audit) | 31 Oct | Audit cases |
| Tax Audit 3CA/3CB-3CD | 30 Sep | Audit cases |
| ROC AOC-4 | 29 Oct | Pvt Ltd |
| ROC MGT-7 | 28 Nov | Pvt Ltd |
| LLP Form 11 | 30 May | LLP |
| LLP Form 8 | 30 Oct | LLP |

> ⚠️ Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals.

---

## Security

- Every API query is scoped to `firm_id` from JWT — cross-firm data access is impossible
- Roles: `owner` > `maintainer` > `staff` — enforced at the route level
- Passwords: bcrypt-hashed via passlib
- Destructive actions: two-step (type client name + modal confirm) + AuditLog entry
- CORS locked to configured origins
- **Never stored:** portal passwords, DSC PINs, bank credentials, card numbers

---

## Deployment

| Service | Platform | Status |
| --- | --- | --- |
| **Frontend** | Vercel (free) | ✅ Live — <https://ledgr-app-mu.vercel.app> |
| **Backend** | Render (free) | 🔄 Configuring — see DEPLOY.md |
| **Database** | Supabase (free) | SQLite locally, PostgreSQL in production |

See **DEPLOY.md** for the complete step-by-step guide.

---

## Roadmap (Post-MVP)

- Direct e-filing / DSC integration with GST portal / MCA
- Client-facing portal with document upload
- WhatsApp & email auto-send (currently draft-only)
- Native mobile app (React Native — backend API is mobile-ready)
- Payment gateway integration
- India data residency (self-hosted PostgreSQL, DPDP Act compliance)
- Multi-language UI (Hindi, Marathi, Tamil)
- Celery + Redis for background jobs (replace APScheduler at scale)
