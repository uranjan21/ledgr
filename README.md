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
| **Dashboard** | Role-specific daily view. Owners and maintainers see firm-wide load; staff see only their assigned work, with firm financials withheld. |
| **Clients** | Client registry with PAN/GSTIN/CIN, a compliance profile (which returns apply), grouping, and a per-client activity timeline. |
| **Compliance** | Auto-generated statutory deadline calendar for GST, TDS, ITR and ROC, plus a government-notice tracker. |
| **Filing Hub** | The workflow engine: each filing cycle moves *documents pending → received → verified → filed*, with reminders and auto-invoicing on completion. |
| **Documents** | Per-client workspace pairing a required-document checklist with uploaded files; received files tick the checklist. Reading documents automatically is an AI feature and is currently off — see [Coming soon](#coming-soon). |
| **WhatsApp** | Clients send documents over WhatsApp; they land in a review queue (accept / reject with auto-reply). Each firm connects its own Cloud API number. |
| **Tasks** | Kanban and table views, drag-and-drop, multi-assignee, projects and tags. |
| **Billing** | Invoices with GST, recurring billing, UPI payment links, digital receipts, and a per-client collections tracker. |
| **Client portal** | A link-addressed page where a client uploads documents and sees their invoices and deadlines, without an account. |
| **Credential vault** | Per-client government-portal logins, encrypted at rest. Reveal is restricted to owner/maintainer and audited. |
| **Admin** | Team management, roles, employee profiles, and the firm-wide audit log. |

### The assistant

Ledgr ships an assistant that uses no AI at all. It answers from a built-in
statutory FAQ (GST and GSTR-9 late fees, s.234E, s.271C, advance tax, s.44AB
audit limits, due dates, ITR, ROC) and from queries over the firm's own data —
*which clients have GST due in the next 7 days*, *what is pending for Sharma
Traders*, *which invoices are unpaid*. Deterministic, instant, zero cost.

The Claude-backed copilot behind it, for questions neither covers, is off — as
are the other AI features. See [Coming soon](#coming-soon).

### Coming soon

Two features are built but deliberately switched off, and one is not planned.
They are presented in the app as "coming soon", listed in one place under
**Guide → Coming soon**. The reasoning and the remaining work for each is in
[DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).

| Feature | State | Why |
| --- | --- | --- |
| **AI features** — daily brief, copilot, backlog planner, document extraction, message drafter, notice parsing | Built, off (`AI_ENABLED=false`) | Never run against a real API key, so no answer has ever been judged. A confidently wrong figure read off a GST notice is worse than no figure. |
| **Government portal sync** | Interface built, off (`GOVT_SYNC_ENABLED=false`) | Needs a contract with a licensed GSP. Filing Hub's manual route — open the portal, file, mark it filed — is the shipped path. |
| **Email and SMS to clients** | Not implemented, not planned | Folded into WhatsApp, where Indian clients actually reply. Messages you compose are still saved and logged against the client. |

With AI on, usage is capped per user, per day and per firm (`AI_LIMIT_*`,
`AI_FIRM_TOKEN_BUDGET_DAILY`) so a runaway loop cannot run up an unbounded bill.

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
| AI | Anthropic Claude — Haiku for classification, Sonnet for reasoning. Currently switched off; see [Coming soon](#coming-soon). |
| Blob storage | Supabase Storage, with a local-disk fallback |
| Background jobs | APScheduler, in-process |

Roughly 28 data models, 27 routers, 166 REST endpoints, 22 frontend feature areas.

---

## Running it locally

**Prerequisites:** Python 3.11+, Node.js 20+. No Anthropic API key is needed: the
AI features are switched off in this release and everything else works without
them.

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
| `AI_ENABLED` | `false` by default. AI features are presented as coming soon; see [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) before turning it on. |
| `ANTHROPIC_API_KEY` | Only read when `AI_ENABLED=true`. With the flag on and no key, AI routes answer 503 "not configured". |
| `GOVT_SYNC_ENABLED` | `false` by default. Portal sync needs a GSP contract; Filing Hub's manual route is the shipped path. |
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
- **Government portal sync is switched off** (`GOVT_SYNC_ENABLED=false`).
  `app/services/gsp/` defines the adapter interface and ships a manual default
  and a sandbox stub. Nothing talks to gst.gov.in: that needs a licensed GSP, and
  scripting the portal logins directly is not sanctioned by the authorities.
- **The AI features are switched off** (`AI_ENABLED=false`) and have never run
  against a real key, so their output quality is unmeasured. There is also
  prompt-injection work outstanding on the document routes before real client
  documents should pass through them — see [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).
- **Email and SMS are not implemented.** Composing and logging a client message
  works; delivery over those two channels does not exist and is not planned.
  WhatsApp is the delivery channel.
- **The test suite runs only on SQLite**, while production is PostgreSQL. That
  gap has already cost one production bug (timezone-aware timestamps into naive
  columns, which asyncpg rejects — fixed in `app/core/database.py`). Run the
  suite against Postgres rather than waiting for the next one.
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
