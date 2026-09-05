# Ledgr

**Practice management for Indian Chartered Accountants.** Clients, statutory
compliance deadlines, document collection, filing workflow, billing and team — in
one multi-tenant workspace, with Claude-powered assistance where it earns its keep.

React + TypeScript frontend · FastAPI + PostgreSQL backend · MIT licensed.

---

## Contents

- [What it does](#what-it-does)
- [Screenshot tour](#screenshot-tour) — *not yet included*
- [Tech stack](#tech-stack)
- [Running it locally](#running-it-locally)
- [Demo data](#demo-data)
- [Repository layout](#repository-layout)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security](#security)
- [Status and limitations](#status-and-limitations)
- [Contributing](#contributing)
- [License](#license)

---

## What it does

A CA firm's work is a queue of statutory deadlines, a scramble for client
documents, and an invoice at the end. Ledgr models that directly.

| Module | What it does |
| --- | --- |
| **Dashboard** | Role-specific daily view. Owners see firm-wide load and an AI brief; staff see only their assigned work. |
| **Clients** | Client registry with PAN/GSTIN/CIN, a compliance profile (which returns apply), grouping, and a per-client activity timeline. |
| **Compliance** | Auto-generated statutory deadline calendar for GST, TDS, ITR and ROC, plus a government-notice tracker. |
| **Filing Hub** | The workflow engine: each filing cycle moves *documents pending → received → verified → filed*, with reminders and auto-invoicing on completion. |
| **Documents** | Per-client workspace pairing a required-document checklist with uploaded files. AI classifies and extracts fields; received files tick the checklist. |
| **WhatsApp** | Clients send documents over WhatsApp; they land in a review queue (accept / reject with auto-reply). Each firm connects its own Cloud API number. |
| **Tasks** | Kanban and table views, drag-and-drop, multi-assignee, projects and tags. |
| **Billing** | Invoices with GST, recurring billing, UPI payment links, digital receipts, and a per-client collections tracker. |
| **Client portal** | A link-addressed page where a client uploads documents and sees their invoices and deadlines, without an account. |
| **Credential vault** | Per-client government-portal logins, encrypted at rest. Reveal is restricted to owner/maintainer and audited. |
| **Admin** | Team management, roles, employee profiles, and the firm-wide audit log. |

### The AI parts

Five Claude-backed features, each with a deterministic fallback — the app is fully
usable with no API key, and AI routes return a clean `503` rather than failing a page.

| Feature | Purpose | Model |
| --- | --- | --- |
| Daily brief | Morning summary of deadlines, overdue items and risks | Haiku |
| Document extraction | Classify a document, extract structured fields, raise tasks for notices | Haiku → Sonnet |
| Copilot | Read-only tool-calling agent answering questions about the firm's own data | Sonnet |
| Backlog planner | Ranks overdue work by penalty exposure (₹/day) and estimated effort | Sonnet |
| Message drafter | Drafts client reminders for review before sending — never auto-sends | Sonnet |

Usage is capped per user, per day and per firm (`AI_LIMIT_*`, `AI_FIRM_TOKEN_BUDGET_DAILY`)
so a runaway loop cannot run up an unbounded bill.

### Compliance deadline engine

Recurring statutory deadlines are generated from each client's compliance profile:

| Return | Cadence | Applies to |
| --- | --- | --- |
| GSTR-1 | 11th of the following month | GST regular / QRMP |
| GSTR-3B | 20th of the following month | All GST registrants |
| GSTR-9 (annual) | 31 Dec | GST registrants |
| TDS payment | 7th (30 Apr for March) | TDS deductors |
| TDS returns 24Q/26Q | 31 Jul · 31 Oct · 31 Jan · 31 May | TDS deductors |
| Advance tax | 15 Jun · 15 Sep · 15 Dec · 15 Mar | ITR filers |
| ITR (non-audit) | 31 Jul | Individuals |
| ITR (audit) | 31 Oct | Audit cases |
| Tax audit 3CA/3CB-3CD | 30 Sep | Audit cases |
| ROC AOC-4 | 29 Oct | Private limited |
| ROC MGT-7 | 28 Nov | Private limited |
| LLP Form 11 | 30 May | LLP |
| LLP Form 8 | 30 Oct | LLP |

> **These dates are indicative.** Statutory due dates change, and extensions are
> common. Verify against the official GST, MCA and Income Tax portals before
> relying on any date this app shows you.

---

## Screenshot tour

Not yet included. If you deploy an instance, `docs/screenshots/` is the intended home.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, React Router 6, TanStack Query 5, Zustand |
| Styling | styled-components with semantic theme tokens. No Tailwind, no shadcn. |
| Design system | `@ledgr/ui` — an in-repo workspace package, built with tsup |
| Backend | FastAPI, SQLModel (SQLAlchemy 2 async), Pydantic v2 |
| Database | PostgreSQL in production (asyncpg) · SQLite locally and in tests |
| Auth | JWT (PyJWT, HS256) with passlib/bcrypt |
| AI | Anthropic Claude — Haiku for cheap classification, Sonnet for reasoning |
| Blob storage | Supabase Storage, with a local-disk fallback |
| Background jobs | APScheduler, in-process |

Roughly 28 data models, 27 routers, 166 REST endpoints, 22 frontend feature areas.

---

## Running it locally

**Prerequisites:** Python 3.11+, Node.js 20+. An Anthropic API key is optional —
without it the AI features degrade gracefully and everything else works.

### Quick start

```bash
git clone https://github.com/uranjan21/ledgr.git
cd ledgr
cp .env.example backend/.env      # then edit: set JWT_SECRET at minimum
./run.sh                          # starts both servers
```

`run.sh` creates the backend virtualenv, starts uvicorn on **:8000** and Vite on
**:5173**, and seeds demo data if `SEED_TOKEN` is set.

### Manual

Two things trip people up, so they are called out first:

1. **This is an npm-workspaces monorepo.** Install from the repo root. `npm ci`
   inside `frontend/` cannot resolve the `@ledgr/ui` workspace dependency.
2. **The frontend imports `@ledgr/ui` from its built `dist/`**, which is
   gitignored. Run `npm run build:ui` before anything else, and again after
   editing the package — Vite pre-bundles dependencies and will not notice
   otherwise.

```bash
# Frontend (from the repo root)
npm ci
npm run build:ui
npm run dev:frontend            # → http://localhost:5173

# Backend
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

The Vite dev proxy sends `/api` to `http://localhost:8000`, so the backend has to
be on port 8000 specifically.

SQLite is created automatically at `backend/cadesk.db` on first start. The
filename still carries the project's pre-rename name (CA-Desk → Ledgr); so do a
few internal identifiers.

### Configuration

Copy `.env.example` to `backend/.env`. Every setting is documented there and in
`backend/app/core/config.py`. The ones that matter:

| Variable | Notes |
| --- | --- |
| `JWT_SECRET` | Required. The app refuses to start in production with a default or short value. |
| `DATABASE_URL` | `sqlite+aiosqlite:///./cadesk.db` locally. A `postgres://` URL is rewritten to asyncpg automatically. |
| `ANTHROPIC_API_KEY` | Optional. Without it, AI endpoints return 503 and the rest of the app is unaffected. |
| `SEED_TOKEN` | Required to call `POST /api/seed`, in every environment. |
| `WHATSAPP_PROVIDER` | `mock` by default — no external calls, fully testable. `meta` for the real Cloud API. |
| `SUPABASE_*` | Optional locally, **required on any host with an ephemeral filesystem** — see [Deployment](#deployment). |

---

## Demo data

```bash
curl -X POST http://localhost:8000/api/seed -H "X-Seed-Token: $SEED_TOKEN"
```

Creates a demo firm with 12 clients, compliance events, tasks, documents and invoices.

| Role | Email | Password |
| --- | --- | --- |
| Owner | `demo@ledgr.in` | `demo1234` |
| Maintainer | `amit@ledgr.in` | `amit1234` |
| Staff | `priya@ledgr.in` | `staff1234` |

`backend/app/seed/demo_data.py` is the source of truth; if this table ever
disagrees with it, the seed file wins.

---

## Repository layout

```text
ledgr/
├── backend/
│   └── app/
│       ├── main.py          FastAPI app, lifespan, startup migrations
│       ├── core/            config · database · security · deps (auth + RBAC)
│       │                    crypto (Fernet) · storage (blobs) · rate limiting
│       ├── models/          28 SQLModel tables, all scoped by firm_id
│       ├── schemas/         Pydantic request/response DTOs
│       ├── api/             27 routers, mounted under /api
│       ├── ai/              Claude integration and prompts
│       ├── services/        deadline engine · GST sync · reminders · billing
│       ├── jobs/            APScheduler cron jobs
│       └── seed/            demo data
│
├── frontend/src/
│   ├── api/client.ts        typed fetch wrapper (no axios)
│   ├── lib/                 auth store, query client, formatting
│   ├── components/          app shell, toolbar, master-detail
│   └── features/            22 page areas, one directory each
│
├── packages/ledgr-ui/       the @ledgr/ui design system
│
├── vercel.json              frontend build + headers (monorepo-aware)
├── render.yaml              backend service + database blueprint
├── docker-compose.yml       self-hosting: Caddy + FastAPI + PostgreSQL
├── ARCHITECTURE.md          system design, data model, key workflows
├── DEPLOY.md                deployment guide
├── CONTRIBUTING.md          development workflow and conventions
└── SECURITY.md              security model and vulnerability reporting
```

---

## Testing

```bash
# Backend — 358 tests
cd backend && ENVIRONMENT=development python -m pytest -q
ruff check .

# Frontend
cd frontend && npm test
npx tsc -b --noEmit
npx eslint .

# Design system
npm run type-check --workspace @ledgr/ui
```

CI runs all of the above on every pull request, plus a job asserting that the
backend still refuses to boot in production with a weak `JWT_SECRET` or wildcard
CORS.

Backend coverage is good — every router has tests, including tenant isolation and
role gating. **Frontend coverage is not**: 6 test files against 22 feature areas.
See [CONTRIBUTING.md](CONTRIBUTING.md) if you want somewhere useful to start.

---

## Deployment

Two supported paths, both documented step by step in **[DEPLOY.md](DEPLOY.md)**:

1. **Vercel + Render** — frontend on Vercel, API and PostgreSQL on Render.
   Free tiers work for evaluation. This is what `vercel.json` and `render.yaml` configure.
2. **Docker Compose on one VPS** — Caddy (auto-TLS) + FastAPI + PostgreSQL.
   Costs a few dollars a month, but has no cold starts and a persistent volume.

> **Read this before letting anyone upload a real document.** On Render, Fly,
> Railway and similar hosts the filesystem is ephemeral: it is wiped on every
> deploy, and on free tiers whenever the instance sleeps. Ledgr writes uploads to
> local disk and mirrors them to Supabase Storage only if `SUPABASE_URL` and
> `SUPABASE_SERVICE_ROLE_KEY` are set. Without them, every client document is
> destroyed on the next deploy, silently. Either configure Supabase or self-host
> with a mounted volume.

---

## Security

The full model — tenancy, roles, secret handling, and what is deliberately *not*
protected — is in **[SECURITY.md](SECURITY.md)**, along with how to report a
vulnerability. In brief:

- **Multi-tenancy** is the core invariant: every query filters on the `firm_id`
  carried in the JWT. Cross-firm reads are covered by tests on every router.
- **Roles** are `owner` > `maintainer` > `staff`, enforced server-side. The UI
  hides what a role cannot do; the API is what actually enforces it.
- **Passwords** are bcrypt-hashed. Login runs the same work for unknown emails so
  response time does not reveal which addresses are registered.
- **Client portal passwords are stored reversibly**, encrypted with Fernet,
  because the product's job is to hand them back to the CA. Reveal is restricted
  to owner/maintainer and every reveal is audited. This is a real, deliberate
  risk — read the SECURITY.md section before storing anything sensitive.
- **The client portal is unauthenticated**, addressed by an unguessable UUID.
  Anyone holding the link sees that client's documents, invoices and deadlines.

---

## Status and limitations

Honest assessment, so you can judge whether this fits your use:

- **Production-shaped, not battle-tested.** The tests pass and the security model
  is coherent, but this has not run a real firm's year-end.
- **Money is stored as `float`, not `Decimal`.** Binary rounding accumulates in
  invoice totals. Fixing it needs a data migration; it is the most significant
  known correctness issue.
- **No Alembic.** Schema changes are additive: new columns go in the `migrations`
  dict in `app/main.py`, which runs on startup. Workable at this size, but it is
  not a migration system and will not survive a rename or a type change.
- **Government portal sync is not implemented.** `app/services/gsp/` defines the
  adapter interface and ships a manual and a sandbox stub. Nothing talks to
  gst.gov.in — and automating those logins is not sanctioned by the authorities.
- **WhatsApp defaults to a mock provider.** Real sending needs a Meta Cloud API
  number per firm; see [WHATSAPP_SETUP.md](WHATSAPP_SETUP.md).
- **Frontend test coverage is thin**, as noted above.
- **The scheduler is in-process.** It must run in exactly one process
  (`RUN_SCHEDULER`), which caps horizontal scaling until it moves to a worker.

---

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers
the development workflow, the conventions that matter (multi-tenancy, the
migration rule, the `@ledgr/ui` build step), and where help is most useful.

---

## License

MIT — see [LICENSE](LICENSE).

Ledgr is not affiliated with, endorsed by, or connected to the Institute of
Chartered Accountants of India, the GST Network, the Ministry of Corporate
Affairs, or the Income Tax Department. It is a practice-management tool, not
tax advice.
