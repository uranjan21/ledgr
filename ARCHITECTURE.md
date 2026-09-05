# Ledgr — Architecture & System Design

> A multi-tenant SaaS practice-management platform for Indian Chartered Accountants:
> client management, GST/TDS/ROC/ITR compliance tracking, AI document extraction,
> billing, and a client self-service portal.

**Deployment:** Vercel (frontend) + Render (API + PostgreSQL) is the primary supported path; Docker Compose on a single VPS (Caddy edge + FastAPI + PostgreSQL) is the self-hosting option. See [DEPLOY.md](DEPLOY.md).

---

## 1. What it is

Ledgr digitises the day-to-day of a CA firm:

- **Clients** — registry with compliance profiles (which returns each client must file), health scoring, document checklists.
- **Filing Hub** — the core workflow engine. Tracks every GST/TDS/ROC/ITR filing cycle from *documents pending* → *received* → *verified* → *filed*, with WhatsApp reminders and auto-invoicing on completion.
- **Compliance** — a regulatory radar: auto-generated statutory deadlines + a government-notice tracker.
- **Documents** — upload + AI extraction (Claude vision / PDF text) into structured fields, grouped per client.
- **Billing** — invoices (with GST), recurring billing, UPI-QR receipts.
- **AI Assistant** — Claude-powered copilot, daily brief, message drafting, backlog planning.
- **Client Portal** — unauthenticated, capability-URL access for clients to upload docs and view invoices/deadlines.

---

## 2. Tech stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18.3, TypeScript 6, Vite 8, React Router 6.30, TanStack Query 5, styled-components 6 |
| **Design system** | `@ledgr/ui` (in-repo workspace package, tsup-built), semantic theme tokens |
| **Backend** | FastAPI 0.115, SQLModel 0.0.24 / SQLAlchemy 2 (async), Pydantic v2 |
| **Database** | PostgreSQL (prod, via asyncpg) · SQLite/aiosqlite (local + tests) |
| **AI** | Anthropic Claude (Haiku for fast classification, Sonnet for extraction/reasoning) |
| **Storage** | `app/core/storage.py` — local disk, mirrored to Supabase Storage when configured |
| **Auth** | JWT (PyJWT, HS256), passlib/bcrypt |
| **Jobs** | APScheduler (in-process scheduler) |
| **Hosting** | Vercel + Render + Supabase · or a single VPS via Docker Compose (Caddy + FastAPI + PostgreSQL) |

**Scale of the codebase:** 28 data models · 27 API routers · 166 REST endpoints · 22 frontend feature areas · 9 AI modules.

---

## 3. Deployment topology

**Primary: Vercel + Render.** The SPA is a static build on Vercel; the API and
PostgreSQL run on Render. `VITE_API_URL` is baked into the bundle at build time
and also becomes the app's CSP `connect-src`, so the two sides must be configured
to agree. Render's filesystem is ephemeral, which makes Supabase Storage
mandatory there rather than optional.

**Self-hosting: single VPS via Docker Compose** (`docker compose up -d --build`).
Three containers on one host, only the edge is exposed:

```
        Internet (:80 / :443)
              │
        ┌─────▼──────┐   web  (Caddy) — auto-TLS via Let's Encrypt
        │    web     │   • serves React SPA (index.html fallback)
        │  (Caddy)   │   • reverse_proxy /api/* → backend:8000
        └─────┬──────┘
              │ internal docker network (db + backend NOT published)
        ┌─────▼──────┐   backend (FastAPI/uvicorn, 1 worker → unique scheduler)
        │  backend   │   • volume: /app/storage  (uploaded documents)
        └─────┬──────┘
              │ asyncpg
        ┌─────▼──────┐   db (PostgreSQL 16)
        │     db     │   • volume: pgdata
        └────────────┘
```

- **Same-origin**: Caddy serves the SPA and proxies `/api` → backend, so the browser
  makes same-origin calls (`VITE_API_URL` defaults to `/api`; no CORS needed).
- **TLS**: Caddy auto-provisions HTTPS from `DOMAIN`; certs persist in `caddy_data`.
- **Persistence**: `pgdata` (DB), `storage` (documents), `caddy_data` (certs) are
  named volumes that survive restarts/redeploys.
- **Production guard**: the backend refuses to boot with a weak `JWT_SECRET` or
  `*`/empty CORS when `ENVIRONMENT=production`.

> Files: `docker-compose.yml`, `Dockerfile.web` (monorepo → Caddy), `backend/Dockerfile`,
> `Caddyfile`, `.env.production.example`. See `DEPLOY.md` for the step-by-step.

**Managed split** — `vercel.json` at the repo root (Vercel SPA) + `render.yaml`
(Render FastAPI) + Supabase (Postgres + Storage), wired by `VITE_API_URL` and
`BACKEND_CORS_ORIGINS`.

---

## 4. Backend architecture

### 4.1 Layering

```
app/
├── main.py            # FastAPI app, lifespan (db init, migrations, scheduler), router mounting
├── core/
│   ├── config.py      # Pydantic settings + production secret guard + DB-URL normalizer
│   ├── database.py    # async engine, session factory, get_session dependency
│   ├── deps.py        # get_current_user, get_firm_id, require_owner  (auth + tenant scoping)
│   ├── security.py    # JWT encode/decode, password hashing
│   └── ai_limiter.py  # per-firm AI rate limiting
├── models/            # 24 SQLModel tables (firm, user, client, gst_filing, invoice, …)
├── api/               # 23 routers — one per resource (thin HTTP layer)
├── ai/                # 7 Claude integration modules (extraction, copilot, drafters, planners)
└── jobs/scheduler.py  # APScheduler recurring jobs (reminders, recurring billing)
```

**Request lifecycle:**
`HTTP → router → Depends(get_current_user) → Depends(get_firm_id) → business logic → async DB session → response model`

### 4.2 Multi-tenancy (the core security invariant)

Every firm's data is isolated by `firm_id`. The `get_firm_id` dependency derives the caller's firm from their JWT, and **every** query is scoped by it:

- **List endpoints**: `select(Model).where(Model.firm_id == firm_id)`.
- **Fetch-by-id**: `row = session.get(Model, id); if row.firm_id != firm_id: 404`.
- **Secondary fetches** (e.g. the client of an invoice) inherit scope because the parent was already firm-verified — referential integrity keeps them in-tenant.
- **Privileged actions** (staff, payroll, deletes) require `require_owner`.

> Audited end-to-end: no cross-tenant read/write path exists.

### 4.3 Authentication

- `POST /api/auth/login` verifies bcrypt password → issues a JWT (`sub`, `firm_id`, `role`, 24 h expiry).
- `HTTPBearer` extracts the token; `get_current_user` decodes it and loads the user.
- Login is **rate-limited** (`AUTH_RATE_LIMIT_PER_MIN`, default 10/min) to blunt credential stuffing.
- Frontend stores the JWT in `localStorage` and bootstraps fresh identity via `/api/auth/me` on every load (auto-logout on 401).

### 4.4 Database & migrations

- Async engine via `create_async_engine`; `DATABASE_URL` is **auto-normalized** to the `postgresql+asyncpg://` driver (so a pasted Supabase `postgresql://` URL just works).
- Tables created on boot (`SQLModel.metadata.create_all`).
- Lightweight forward migrations run in `main.py` lifespan (idempotent `ALTER TABLE … ADD COLUMN`). *(Roadmap: migrate to Alembic for versioned schema history.)*
- 41 indexes defined across models; foreign keys (`firm_id`, `client_id`) are indexed.

### 4.5 AI subsystem (`app/ai/`)

| Module | Purpose | Model tier |
|--------|---------|-----------|
| `claude_client.py` | Singleton `AsyncAnthropic` client, tool-use wrapper | — |
| `document_extraction.py` | Classify a document + extract structured fields | Sonnet + PDF text/vision |
| `copilot.py` | Conversational assistant over firm data | Sonnet |
| `daily_brief.py` | Morning practice summary | Sonnet |
| `message_drafter.py` / `reminder_drafter.py` | WhatsApp/email draft generation | Haiku |
| `backlog_planner.py` | Suggests task priorities | Sonnet |

- **Cost control:** Haiku for cheap classification, Sonnet for reasoning; PDF text is extracted with `pdfplumber` *before* falling back to the Vision API; per-firm AI rate limiting.
- **Robustness:** extraction refuses to run on empty document content (returns a clean 404 rather than a garbage result).

### 4.6 Scheduled jobs

APScheduler runs in-process (started/stopped in the app lifespan): recurring-billing invoice generation and reminder dispatch. Failures are logged, never fatal to boot.

---

## 5. Frontend architecture

### 5.1 Structure

```
src/
├── App.tsx            # Router: public + protected route groups, ErrorBoundary, Suspense, 404
├── main.tsx           # ThemeProvider + QueryClientProvider
├── api/client.ts      # fetch wrapper (ApiError with status + detail)
├── lib/
│   ├── auth.ts        # Zustand auth store (token/role/name) + localStorage sync
│   ├── query.ts       # QueryClient + GLOBAL mutation error toast
│   └── name.ts        # honorific-aware name helpers
├── components/Layout.tsx   # app shell: sidebar, header, notifications, global search
└── features/          # 19 feature folders (clients, filing, compliance, documents, billing, …)
```

### 5.2 Routing & code-splitting

- Every route component is **lazy-loaded** (`React.lazy`), wrapped in `<Suspense>` with a spinner fallback.
- `ProtectedRoute` redirects unauthenticated users to `/login`; a `*` catch-all renders a 404 page inside the shell.
- Result: initial JS dropped from **1.28 MB → 173 KB** app chunk; React/vendor/query/styled split into separately-cached chunks.

### 5.3 State management

- **Server state**: TanStack Query (`staleTime` 30 s, 1 retry). Cache is cleared on login/logout to prevent cross-session leakage.
- **Auth state**: Zustand store mirrored to `localStorage`.
- **Local UI state**: component `useState`.
- **Global failure feedback**: a `MutationCache.onError` toasts any mutation failure that doesn't define its own handler — no silent failures.

### 5.4 Design system (`@ledgr/ui`)

- Semantic theme tokens (color roles, spacing scale, radii, motion) consumed via styled-components `ThemeProvider`; CSS custom properties (`--ledgr-*`) mirror them for inline styles.
- Shared primitives: `PageHeader`, `Toolbar`/`CmdBar`, `Button`, `Select`, `DropdownMenu`, `Dialog`, `Toast`, `Badge`, `EmptyState`, `Skeleton`.
- Built with tsup (DTS verified after each rebuild — a known silent-failure gotcha).

---

## 6. Data model (core entities)

```
Firm 1───* User            (owner | maintainer | staff)
 │
 ├──* Client ──* ComplianceProfile      (which returns the client files)
 │      │
 │      ├──* GSTFilingCycle ──* CycleDocumentLink ──* Document
 │      ├──* ComplianceEvent            (deadlines + notices)
 │      ├──* Document ──(AI)── extracted_fields
 │      ├──* Invoice  ──* line_items
 │      ├──* RecurringBilling
 │      └──* Note / TimelineEntry / ClientMessage / CommunicationLog
 │
 ├──* Office / TaskTemplate / AutomationRule / ReminderTemplate / ReminderConfig
 ├──* Task ──* checklist
 ├──* SalaryRecord  (owner-only)
 └──* AuditLog / AIInteraction
```

Every table carries `firm_id`; client-scoped tables also carry `client_id`.

---

## 7. Key workflows

### 7.1 GST filing lifecycle (the heart of the app)

Two coupled state machines per cycle:

```
Doc Status:    not_received ──▶ partially_received ──▶ received
                   │                    │                  │
Filing Status: pending_data ─▶ data_requested ─▶ data_received ─▶ data_verified ─▶ filing_in_progress ─▶ filed
               └────── collection phase ──────┘   └──────── filing phase (docs in) ────────┘
```

**Interdependence (enforced on both client and server):**
- *Lower bound* — a filing can't run ahead of its documents (can't be `filed` while docs `not_received` → HTTP 422).
- *Upper bound* — once docs are `received`, the collection statuses (`pending_data`/`requested`/`data_received`) disappear; only **Ready to File → Filing → Filed** remain.
- *Auto-reconcile* — changing doc status snaps filing status to stay consistent (docs received → jumps to *Ready to File*; regression → back to *Requested*). `filed` is terminal.

On transition to `filed`, the backend auto-creates an invoice + a success message and the UI offers a WhatsApp compose.

### 7.2 Document AI extraction

```
Upload ─▶ store (Supabase or local) ─▶ Document row
   ─▶ POST /api/ai/extract/{id}
   ─▶ load bytes (local→cloud fallback, guarded against empty)
   ─▶ pdfplumber text OR Claude vision
   ─▶ Claude classify + extract structured fields
   ─▶ persist doc_class + extracted_fields  ─▶ inline editable in UI
```

### 7.3 Bulk WhatsApp reminders

Select cycles → `POST /api/gst-filing/bulk-remind` → **batch-fetches** all cycles + clients in 2 queries (not 2×N) → personalised messages returned for WhatsApp → advances status + increments reminder count.

### 7.4 Compliance radar

`Generate Deadlines` reads each client's compliance profile and materialises statutory `ComplianceEvent`s. The UI groups them by urgency (Overdue / This Week / Later / Completed), with clickable stat filters, a calendar view, and a separate government-notice tracker.

### 7.5 Client portal (unauthenticated)

`/portal/:client_id` is a capability URL (unguessable UUID, rate-limited). Clients can view their info, upload documents, and see non-draft invoices + deadlines — all strictly scoped to that `client_id`.

---

## 7A. Status model & Source of Truth (SSOT)

The same real-world fact (a return filed, documents received, an invoice paid) shows up on several
screens. To avoid contradictory states and "where do I actually change this?" confusion, every status
has **exactly one owning screen** where it is edited. Every other screen renders it **read-only** with a
deep-link back to the owner, and the backend propagates changes so mirrors never drift.

| Concept | Owner (edit here) | Read-only mirrors | Sync mechanism |
|---------|-------------------|-------------------|----------------|
| GST return filed (`GSTFilingCycle.status`) | **Filing Hub** | Deadlines calendar (`gstr1`/`gstr3b`/`gstr9` `ComplianceEvent`s), Dashboard, Client Detail | On `status="filed"`, `_sync_compliance_event()` flips the matching `ComplianceEvent`(s) → `filed`. Matched by `client_id` + GST kind + a label from `_period_to_labels(cycle.period)` (e.g. `"2026-01"`→`"Jan 2026"`, `"2025-26"`→`"FY 2025-26"`). |
| TDS / ITR / ROC / advance-tax deadlines (`ComplianceEvent.status`) | **Deadlines** | Dashboard, Client Detail | No Filing-Hub workflow — this calendar is their owner and stays editable. |
| Required document received / pending (`DocumentChecklist.status`) | **Documents** workspace | Left-panel pending badge, Dashboard | The onboarding checklist. "Pending" = a required document not yet received. `checklist_sync.auto_receive_for_document()` flips the matching item → `received` when a document is **classified by AI** (on analyze) or **accepted from WhatsApp** — matched by `Document.doc_class` ↔ `DocumentChecklist.doc_type` (normalized). Manual override via the file Details dialog or status toggle. |
| Per-period document readiness (`GSTFilingCycle.doc_status`) | **Filing Hub** (auto-derived, CA can override) | Dashboard "docs pending" | `recompute_doc_status()` derives it from `CycleDocumentLink` × `Document.review_status`: ≥1 relevant **accepted** linked doc → `received`; links but none accepted → `partially_received`; none → `not_received`. Runs on link and on accept/reject. |
| WhatsApp document **to review** (`Document.review_status`) | **WhatsApp Hub** | (none — it's the intake queue) | "To review" = a client-sent file not yet accepted/rejected. Accepting it files the document, triggers `recompute_cycles_for_document()` (Filing readiness) **and** `auto_receive_for_document()` (checklist). Distinct concept from the Documents "pending". |
| Invoice paid (`Invoice.status`) | **Billing** | Dashboard, Client Detail | Already single-owner; mirrors are pure reads. Invoices are fully editable/deletable (`PATCH` / `DELETE /invoices/{id}`). |

> **Two different "pending"s, deliberately distinct:** Documents **pending** = an onboarding-required
> document not yet received; WhatsApp **to review** = a received file awaiting accept/reject. They were
> previously both labelled "pending" (confusing) — now disambiguated, and linked: accepting a WhatsApp
> file ticks off the matching required document.

**Frontend convention:** mirror screens render the shared `SourceOfTruthHint` chip
(`frontend/src/components/SourceOfTruthHint.tsx`) — a muted "Manage in <owner> →" link — instead of an
editable control. The Deadlines page shows GST returns this way; Filing Hub labels `doc_status` as
auto-derived; the Dashboard work cells link to their owners.

### 7A.1 Shared "tracker" layout

Billing → By Client, the WhatsApp Hub (By client), and the Documents workspace all use one
master-detail primitive set (`frontend/src/components/MasterDetail.tsx`): a searchable client list on the
left, a stat-pill header + collapsible status groups on the right. The **Documents** workspace unifies
what were two separate tabs (file library + collection checklist) into one per-client screen — "what's
required" (checklist) and "what's collected" (uploaded files with AI analysis) side by side.

---

## 8. Security model

| Control | Implementation |
|---------|----------------|
| Tenant isolation | `firm_id` from the JWT scopes every query; tested per router |
| AuthN | JWT (HS256), bcrypt passwords, 8 h expiry with a sliding `/auth/refresh` |
| AuthZ | Role hierarchy (owner > maintainer > staff); `require_owner` on sensitive routes |
| Rate limiting | Login + portal upload limiters |
| Production guard | Refuses to boot with weak/short `JWT_SECRET`, `*`/empty CORS |
| Transport | HTTPS end-to-end; CORS locked to known origin |
| Frontend headers | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS (via `vercel.json` / the Caddyfile) |
| CSP | Generated at build time from `VITE_API_URL` and injected as a `<meta>` tag, so `connect-src` names the real API origin (`frontend/vite.config.ts`) |
| Blob paths | All storage keys pass through `app/core/storage.py`, which rejects `..`, absolute paths and drive letters |
| Credential vault | Reveal is maintainer+ only and writes an `AuditLog` entry |
| Secrets | `.env` git-ignored; injected via host dashboards. **Note:** keys committed to this repo's early history are compromised — see [SECURITY.md](SECURITY.md) |
| Per-firm secrets at rest | WhatsApp access tokens / app secrets are Fernet-encrypted (`app/core/crypto.py`) before storage; the config API returns only a masked last-4, never the plaintext |

### 8.1 Per-firm WhatsApp connection (multi-tenant)

Each firm connects its **own** WhatsApp number — no shared token. A firm self-serves in two ways:

- **Embedded Signup** (one-click, when `META_APP_ID`/`META_APP_SECRET` are set): the firm authorises
  via a Facebook popup; `POST /whatsapp/connect/exchange` swaps the returned code for that firm's
  token and stores it encrypted.
- **Manual credentials**: the firm pastes its access token / phone-number-id / app-secret / verify-token
  into **WhatsApp Hub → Settings** (`PUT /whatsapp/config`).

Routing: one shared webhook URL. Inbound payloads carry a `phone_number_id` → mapped to the owning
firm's `WhatsAppConfig`; the signature is verified against **that firm's** app secret, and outbound
replies use **that firm's** token (`get_provider(config)`). The webhook GET handshake accepts any
firm's own `verify_token`. Global `WHATSAPP_*` env vars remain a fallback for single-firm/self-hosted
deploys.

---

## 9. Production readiness

**In place:**
- Frontend build is clean, code-split and cached; SPA rewrite and security headers configured.
- The backend refuses to boot under `ENVIRONMENT=production` with a default or short `JWT_SECRET`, or a wildcard/empty CORS list. CI asserts this guard still fires.
- `DATABASE_URL` is normalised to the asyncpg driver, so a pasted `postgres://` URL works unedited.
- PostgreSQL pooling uses `pool_pre_ping` and a 280s recycle, so a connection closed by the provider's pooler does not surface as a 500.
- `/api/health` reports database reachability and returns 503 when it fails, so a load balancer can act on it.
- Multi-tenant isolation is enforced on every router and covered by tests.
- Unhandled exceptions return a generic 500; traces are logged, never sent to the client.
- AI routes degrade to a clean 503 without an API key, and are budget-capped per user and per firm.
- Tests: **358 backend**, **31 frontend**, with ruff and eslint gating CI.

**Operator actions before going live:**
1. **Rotate every secret that was ever committed to git history** — the Anthropic and OpenAI keys, the Supabase credentials, and `JWT_SECRET`. See the runbook in [SECURITY.md](SECURITY.md); revoking at the provider is what matters, not the history rewrite.
2. Set `BACKEND_CORS_ORIGINS` to the exact frontend origin, and `VITE_API_URL` to the API origin plus `/api`.
3. Configure Supabase Storage, or deploy where the disk persists. Without it, uploaded documents are destroyed on the next deploy.
4. Set `WHATSAPP_ENC_KEY` explicitly and record it; deriving it from `JWT_SECRET` couples secret rotation to data loss.
5. Keep `RUN_SCHEDULER=true` on exactly one process.

**Known correctness gaps** are listed in the README under Status and limitations — most significantly, money is stored as `float`.

---

## 10. Testing

| Suite | Tooling | Coverage |
|-------|---------|----------|
| Backend | pytest + pytest-asyncio + httpx + in-memory SQLite | 358 tests, 33 files. Every router, including tenant isolation and role gating on each. |
| Frontend | vitest + React Testing Library + jsdom | 31 tests, 6 files. Auth store, API client, formatting, two components — thin relative to 22 feature areas. |

Run:
```bash
# backend
cd backend && ENVIRONMENT=development python -m pytest -q
# frontend
cd frontend && npm test
```

---

## 11. Known limitations & roadmap

- **Migrations**: ad-hoc `ALTER TABLE` → adopt **Alembic** for versioned, reversible migrations.
- **Auth hardening**: JWT in `localStorage` is XSS-readable; consider httpOnly-cookie sessions.
- **Storage**: wire Supabase Storage for durable documents (ephemeral disk today).
- **Test depth**: expand integration coverage (filing lifecycle end-to-end, billing, portal upload).
- **Observability**: structured logging is in place; add error tracking (Sentry) + request metrics.
- **Phase-2 features**: Tasks, Reports, and Admin pages are built but currently routed to a "Coming Soon" placeholder.

---

*Generated as part of a full-stack production-readiness review. See `DEPLOY.md` for step-by-step deployment.*
