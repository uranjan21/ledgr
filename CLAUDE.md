# ledgr — project reference for Claude Code

CA (Chartered Accountant) practice-management SaaS, brand "Ledgr" (repo/DB internals still say "cadesk" in places — see Naming below). Multi-tenant: every table is scoped by `firm_id`. Read this file first in any new session; it's the map, not the territory — verify specifics against code before relying on them for anything load-bearing (this file gets stale as the app evolves).

## Naming note
The product was renamed CA-Desk → Ledgr (see commit `b980538`). Leftovers from the old name: SQLite file is `cadesk.db`, demo owner email is `demo@ledgr.in` (already renamed), some memory files are prefixed `cadesk-*`. Don't be surprised by the mix.

## Stack
- **Backend:** FastAPI + SQLModel (SQLAlchemy async) + SQLite (dev) / PostgreSQL (prod, via Supabase or Docker Compose). JWT auth (HS256, 24h). APScheduler for background jobs.
- **Frontend:** React 18 + TypeScript + Vite. TanStack Query (server state) + Zustand (`lib/auth.ts`, auth state only). React Router. styled-components.
- **Design system:** `@ledgr/ui` workspace package at `packages/ledgr-ui/`. No Tailwind, no shadcn.
- **AI:** Anthropic SDK (`backend/app/ai/`) — document extraction, daily brief, copilot chat, message drafting, backlog risk-ranking, notice parsing. Haiku for cheap classification, Sonnet for reasoning (see `app/core/config.py` `ANTHROPIC_SMALL_MODEL`/`ANTHROPIC_REASONING_MODEL`).
- **Monorepo:** npm workspaces — `frontend`, `packages/ledgr-ui`. Root `package.json` just has `build:ui`/`dev:ui`/`build:frontend`/`dev:frontend` passthroughs.

## Running locally
`./run.sh` at repo root: kills anything on 8000/5173, creates/reuses `backend/.venv`, starts `uvicorn app.main:app --reload --port 8000` and `npm run dev` (Vite, :5173) in parallel, seeds demo data if `SEED_TOKEN` is set in `backend/.env`.

Manual equivalent:
```bash
cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000
cd frontend && npm run dev
```
Vite's dev proxy hardcodes `/api → http://localhost:8000` (`frontend/vite.config.ts`) — **backend must run on port 8000 specifically**, it's not just a default.

**Env vars** (`backend/.env`, gitignored, already present in this checkout):
- `DATABASE_URL=sqlite+aiosqlite:///./cadesk.db` (dev). Prod uses `postgresql+asyncpg://...`.
- `JWT_SECRET` — refuses to boot in production with a weak/default value.
- `ANTHROPIC_API_KEY` — required for AI features to work at all.
- `WHATSAPP_PROVIDER=mock` by default (no external calls, fully testable) or `meta` for real Cloud API.
- `SEED_TOKEN` — required as `X-Seed-Token` header to call `POST /api/seed` (also disabled outright in production unless set).

**Demo logins** (from `backend/app/seed/demo_data.py` — trust this over README.md, which has stale/wrong passwords):
- Owner (Admin CA): `demo@ledgr.in` / `demo1234` — "CA Rajesh Sharma"
- Staff (Employee): `priya@ledgr.in` / `staff1234` — "Priya Mehta"
- Maintainer (senior staff): `amit@ledgr.in` / `amit1234` — "Amit Verma"

Seed via: `curl -X POST http://localhost:8000/api/seed -H "X-Seed-Token: <value from .env>"`. Idempotent-ish — checks for existing demo user first.

## Directory map

```
backend/app/
  core/       config.py (settings), database.py (engine/session), deps.py (auth+role guards),
              security.py (JWT+hashing), crypto.py (Fernet encrypt/decrypt for secrets at rest)
  models/     ~28 SQLModel tables (see Data model below)
  schemas/    Pydantic request/response DTOs, one file per resource
  api/        ~25 routers, one file per resource, mounted in main.py under /api
  ai/         Claude integration (extraction, copilot, drafting, risk-ranking, notice parsing)
  services/   business logic: deadline_engine, gst_sync, checklist sync, whatsapp_reminders, payments
  jobs/       scheduler.py — APScheduler cron jobs (see Scheduled jobs below)
  seed/       demo_data.py — the only source of demo data, run via /api/seed

frontend/src/
  features/   one dir per page-area: clients, billing, filing, documents, whatsapp, tasks, settings,
              compliance, dashboard, assistant (AI chat), communications, admin, support, guide, about,
              auth, coming-soon, legal, misc, reports
  components/ shared page-level components: Layout (app shell/sidebar), Toolbar (search/filter bar),
              MasterDetail (searchable-list + detail-panel pattern), MobileCard
  lib/        auth.ts (Zustand store), format.ts, selectIcons.tsx (shared <Select> option arrays)
  api/client.ts   thin fetch wrapper — api.get/post/patch/put/delete, attaches Bearer token

packages/ledgr-ui/src/    the design system (see Design system below)
```

## Data model (backend/app/models/)

Core: `user` (role: owner|maintainer|staff), `firm`, `client` (PAN/GSTIN/CIN, `onboarding_status`, `group_id`), `client_group`, `client_credential` (encrypted portal logins).

Compliance/filing: `compliance` (ComplianceProfile — which return types apply; ComplianceEvent — deadline+status), `gst_filing` (GSTFilingCycle — the GST-specific workflow state machine, doc_status + sync fields), `cycle_document_link`, `notice`.

Work: `task`, `task_template`, `project`, `automation_rule`.

Money: `invoice` (status machine, line_items, adjustment/discount fields), `recurring_billing`, `salary`.

Docs/comms: `document`, `document_checklist`, `communication_log`, `client_message`, `reminder_template`, `reminder_config`, `whatsapp`.

Audit: `timeline` (per-client activity feed), `audit_log`, `ai_interaction`.

Org: `office`.

**No Alembic.** Schema changes are additive-only: add the field to the SQLModel class (picked up by `SQLModel.metadata.create_all` in `database.py::init_db` for brand-new tables), AND add an `ALTER TABLE ... ADD COLUMN` entry to the `migrations` dict in `main.py::_run_migrations()` for new columns on *existing* tables (it runs on every startup, wrapped in try/except so "column already exists" is silently fine). One-off data fixes (e.g. the ITR-1..7 → audited/non_audited/salaried remap) go in the same function as raw `UPDATE` statements. **If you add a column to an existing table and forget the migration entry, existing dev/prod databases will 500 on that field** — this has bitten this project before, always add both.

## Auth & multi-tenancy
`POST /api/auth/login` → bcrypt verify → JWT with `sub` (user id), `firm_id`, `role`, 24h expiry, HS256. Every protected endpoint depends on `get_current_user` (decodes JWT, loads User) and `get_firm_id` (pulls firm_id off that user). Every query filters `.where(Model.firm_id == firm_id)` — this is the tenant boundary, never skip it.

Role hierarchy (`core/deps.py`): `owner` (3) > `maintainer` (2) > `staff` (1). Guards: `require_owner`, `require_maintainer_plus`. As of 2026-07-01 this hierarchy is actively used for real RBAC gates (client-onboarding approval, billing approval) — see the Stakeholder feedback section below.

## Design system (@ledgr/ui)
Built with `tsup`. **Critical gotcha:** the frontend imports `@ledgr/ui` via its built `dist/` output (workspace symlink → `packages/ledgr-ui` → `package.json` `main`/`module` point at `dist/`), not live source. Editing a `.tsx` file under `packages/ledgr-ui/src/` does **nothing** in the running dev server until you:
```bash
cd packages/ledgr-ui && npm run build
# then restart the frontend dev server — Vite pre-bundles deps and won't
# auto-detect the change otherwise
lsof -ti:5173 | xargs kill && cd frontend && npm run dev
```
Style: claymorphism — soft shadows instead of hard borders on buttons/cards, teal `#114b3f` primary + gold `#c8a449` accent, Archivo body / Fraunces headings, warm off-white `#f5f4f1` background, 14px base (dense pro-SaaS density), 4pt spacing grid. **Border radius:** `sm: 8px`, `md/lg/xl/2xl: 10px` (`frontend/src/theme/tokens.ts` — tightened from a 30px scale, then nudged up from an initial 5px cap on 2026-07-01); pills/circles (badges, avatars, toggle knobs, status dots) stay fully round via `radii.full`/`50%`, that's a different shape category, not part of this scale. `Input`, `Button` (`outline` variant), and now `Card` (`default`/`elevated`/`glass`/`outline`) all have a real `1px solid` border (changed 2026-07-01 — `theme.color.input` for Input, `theme.color.border` for Button/Card/Select) plus the clay shadow — shadow-only definition wasn't visible enough in practice.

**Package/app theme split (2026-07-01):** `@ledgr/ui` no longer owns brand values. `packages/ledgr-ui/src/theme/tokens.ts` only has structural tokens (typography, spacing, shadow, border, motion, zIndex, breakpoint) plus generic type-only shapes `ColorScale`/`PaletteShape`/`RadiiScale`; `theme.ts` only has the `Theme`/`SemanticColor` contract — no `lightTheme`/`darkTheme` exported from the package anymore, and `ThemeProvider`'s `theme` prop is now required (no default). Ledgr's actual palette, radii, and `lightTheme`/`darkTheme` now live in `frontend/src/theme/` (`tokens.ts` + `theme.ts`), imported by `main.tsx`/`test/render.tsx`. Rationale: the package is meant to be plug-and-play across apps (per Utsav), so brand values belong in the consuming app, not the shared package — rebranding Ledgr now never touches `packages/ledgr-ui`, and a second app could adopt the package with its own theme file satisfying the same `Theme` shape.

**Upstream reference package (2026-07-01):** `/Users/utsavranjan/Projects - Agentic AI/Project - AiOs/aios-web/ledgr-ui/` is a sibling `@ledgr/ui` package (same name, same author, different project — "AIOS") that has evolved further and shares this package's exact `theme.ts`/`tokens.ts` *shape* (verified byte-diff — only the actual color values and the 5px radii differ, both intentionally kept as Ledgr's own). Ported from it into this package: `Card` gained `title`/`subtitle`/`icon`/`action`/`size` (`sm|md|lg|none`, padding-only) props plus a `glass` variant, so it can now be used the way `KpiCard`/`StatCard`-style tiles need — while keeping Ledgr's clay shadows and Fraunces `CardTitle` (didn't adopt AIOS's plain shadows/sans title, those are its own brand choices, not structural). `PageHeader` gained a `PageHeaderProvider`/`HeaderActionPortal` context system so a nested component (e.g. a tab) can beam a button into the page-level header's actions slot without prop-drilling, plus mobile-first refinements (subtitle hides below `md`, header wraps). New patterns `AreaToolbar` (the one shared filter/action toolbar — title/left/center/right slots) and `KpiCard` (a thin `Card` wrapper for stat tiles with a trend pill) were added wholesale. `DropdownMenu` picked up a real bug fix — `DropdownMenuItem` was calling `useContext(MenuCtx)` with no `MenuCtx.Provider` ever rendered, so menus never closed on item click; fixed via `useControllableState`. **Deliberately NOT ported:** AIOS's `SelectOption.value: string | number` widening — broke ~30 existing call sites across the frontend for a capability nothing in Ledgr needs; `Badge`'s `radii.md` (Ledgr badges are intentionally pill-shaped, `radii.full`); `EmptyState`'s sans title font (Ledgr uses serif per brand). **Never copy AIOS's `theme.ts`/`tokens.ts` wholesale** — that would silently revert Ledgr's brand colors and the 5px radius cap to AIOS's own generic green/orange placeholder theme. Full spec lives in the auto-memory `default-design-system` (see Memory section).

## Scheduled jobs (backend/app/jobs/scheduler.py)
Only runs if `RUN_SCHEDULER=true` (set false on extra workers/replicas — must run in exactly one process).
- `nightly_refresh` (00:30) — recompute compliance deadline statuses + regenerate deadlines per client.
- `daily_whatsapp_reminders` (10:00) — nudge clients with pending documents, on their filing cadence.
- `daily_govt_sync` (01:00, job id `daily_gst_sync`) — single sweep, one adapter (see below): (1) runs the GSP adapter across all non-`filed` `GSTFilingCycle` rows, same as before, and mirrors sync freshness onto the matching read-only Compliance-calendar event; (2) runs the same adapter directly against every other non-`filed` `ComplianceEvent` (TDS/ITR/ROC/notices — no cycle table of their own). Consolidated 2026-07-02 from two separate jobs (`daily_gst_sync` @01:00 + a short-lived `govt_portal_sync` @02:00 from an uncommitted WIP) that were racing against the same GST returns from different code paths — see "GST filing sync" below.

## GST filing sync — provider status
`app/services/gsp/` defines a provider-agnostic `GSPAdapter` interface (`base.py`, generalized 2026-07-02 to `check_status(client, *, kind, period_label, cycle=None)` so it serves every compliance kind, not just GST) plus `to_govt_status()`, the canonical mapping from `GSPSyncResult` to the calendar's uppercase `FILED|PENDING|ERROR|NOT_CONFIGURED` vocabulary. Two adapters exist: `ManualGSPAdapter` (`manual.py`, the default — deterministically reports `not_configured`, no real portal call) and `SandboxAdapter` (`sandbox.py`, selected by `get_adapter()` when `SANDBOX_API_KEY`/`SANDBOX_API_SECRET` are set in `Settings` — still a stub, no real HTTP call made yet, honestly returns "integration incomplete"). `get_adapter()` in `app/services/gsp/__init__.py` is the single swap point for a real ClearTax/MasterGST/Cygnet/Sandbox.co.in client later — nothing else (scheduler, model, API, UI) needs to change when that happens. Do not attempt to automate login to gst.gov.in or other portals directly (OTP/CAPTCHA, not sanctioned by the respective authorities).

**Two ownership models, one sync mechanism:** GST stays owned by `GSTFilingCycle`/Filing Hub (rich workflow: doc collection, reminders, escalation) — the Compliance calendar (`ComplianceEvent`) is a read-only mirror for GST specifically, kept in sync by `_sync_compliance_event()` (filed-flip) and `_mirror_sync_status_to_compliance_event()` (sync-status freshness), both in `app/api/gst_filing.py`, both called from `app/services/gst_sync.py::sync_cycle()`. TDS/ITR/ROC/notices have no separate cycle table, so `ComplianceEvent` is their sole record and the sync writes land there directly (`POST /compliance/events/{id}/sync`, and the scheduler's second pass). On `CompliancePage.tsx`, `GovtSyncButton` is hidden for GST-kind rows specifically (Filing Hub already has a richer sync action for the same cycle) but shown for every other kind; `SourceOfTruthHint` ("Manage in Filing") stays for all kinds since Filing Hub's gst/tds/roc/itr tabs are where workflow `status` is actually edited for every kind — sync alone never changes that.

## Testing
- **Backend:** `cd backend && ENVIRONMENT=development python -m pytest -q`. 321 tests across 32 files in `backend/tests/` as of 2026-07-02 (every router now has coverage — a 2026-07-02 pass closed the gap from ~7/25 routers tested to all of them): auth flow, role gating, filing status-machine logic, invoice logic, checklist sync, WhatsApp (mock provider), notices, chatbot/templates, agents, salary, client credentials (encryption round-trip), client groups, recurring billing, documents (upload/review), settings (incl. offices/task templates/automation rules), tasks (Kanban/multi-assignee), dashboard aggregation, portal (public endpoints + rate limiter), messages (draft→sent workflow), communication log, reminder templates, document checklist, AI documents, cycle documents, compliance-gen, timeline, notes, AI chat/brief/QA (degrades gracefully without `ANTHROPIC_API_KEY`, per design), admin (staff CRUD/stats/payments), a general smoke test. `conftest.py` has an autouse fixture resetting `app.ai.claude_client`'s module-level client singleton between tests — needed because it's cached per-process and would otherwise leak state across tests if one ever configures a fake key.
- **Frontend:** `cd frontend && npm test` (vitest run) / `npm run test:watch`.
- **Typecheck:** `cd frontend && npx tsc -b --noEmit`. `cd packages/ledgr-ui && npm run type-check`.
- **Backend import sanity check** (fast, catches wiring/circular-import errors without a full pytest run): `cd backend && source .venv/bin/activate && python -c "from app.main import app; print(len(app.routes))"`.
- No CI config found in-repo as of this writing — verify before assuming lint/test gates run automatically on push.
- **Known pre-existing gap (found 2026-07-02, not fixed — separate from this pass's scope):** several AI-adjacent routes (`app/api/ai.py`'s `/backlog-plan`, `/draft-reminder`, `/document-qa`; `app/api/ai_documents.py`'s `/analyze-documents`) call `call_claude`/`call_claude_with_tools` with no `try/except`, so a `RuntimeError` (e.g. missing `ANTHROPIC_API_KEY`) propagates uncaught to a real 500 — inconsistent with `daily_brief.py`/`copilot.py`, which both catch and degrade gracefully. Worth a small hardening pass to make all AI routes fail the same way.

## Known gaps / things to check before relying on them
- **`/tasks`, `/reports`, `/admin`, `/admin/staff/:id` are now wired in `App.tsx`** (fixed 2026-07-02 — previously all rendered `ComingSoonPage` despite `TasksPage.tsx`/`ReportsPage.tsx`/`AdminPage.tsx`/`EmployeePage.tsx` being fully built). The ad-hoc-task and quick-bill features (see backlog below) that live inside `TasksPage.tsx` are reachable now. Verified via `tsc -b`, `vite build`, and API-level checks (login + hit every endpoint each page depends on) — **not yet interactively click-tested in a real browser** (Chrome extension was unreachable in that session); do a manual click-through before treating this as fully closed.
- Preview/dev-server tooling (`preview_start`) has intermittently failed in this environment with a host-side `spawn .../Helpers/disclaimer ENOENT` error unrelated to this repo — if it recurs, fall back to starting `uvicorn`/`vite` directly via Bash (`nohup ... &`) rather than repeatedly retrying the same broken tool call.
- Similarly, the `claude-in-chrome` MCP extension has intermittently been unreachable ("not connected") in this environment — if browser-based verification is unavailable, fall back to `tsc`/`vite build`/direct API `curl` checks and say so explicitly rather than claiming a UI was click-tested when it wasn't.

## Stakeholder feedback backlog (2026-07-01) — implemented, not yet browser-verified

Two batches of feedback drove a large feature pass in the 2026-07-01 session. **All 9 items below are implemented** (backend + frontend). Backend verified via `python -c "from app.main import app"` (162 routes) and direct API calls against the live seeded DB (login, create, RBAC 403s, approve/reject flows, sync all exercised end-to-end). Frontend verified via `npx tsc -b --noEmit` (clean). Not yet click-tested in an actual browser session — do that before treating this as fully closed, and be aware of the `TasksPage` routing gap above when you try (items 4/5 live inside that unwired page).

### Batch 1 — client/billing basics
1. ✅ **Client Groups** — `client_groups` table + `Client.group_id` FK. API: `app/api/client_groups.py`, `?group_id=` filter on `GET /clients`. Frontend: `GroupPicker` in `ClientsPage.tsx` (exported, reused in `ClientDetailPage.tsx`), group filter chip, "Name (count)" display.
2. ✅ **Secure client credentials** — `client_credentials` table (`app/models/client_credential.py`), multiple named entries per client (GST portal, e-filing, MCA, TRACES...). Encrypted with the existing `app/core/crypto.py` `encrypt_secret`/`decrypt_secret` (Fernet, same pattern as WhatsApp secrets). API: `app/api/client_credentials.py`, including a dedicated `POST /client-credentials/{id}/reveal` (decrypt is a deliberate, separate action from listing). Frontend: "Credentials" tab on `ClientDetailPage.tsx` (`CredentialsTab`). Old flat `Client.portal_username`/`portal_password_hint` removed — they were unused in any UI already.
3. ✅ **ITR options simplified** — `ComplianceProfile.itr_type` constrained to `audited | non_audited | salaried` (`backend/app/schemas/client.py` `ITR_TYPES` + validator). Existing ITR-1..7 data remapped via a one-time `UPDATE` in `main.py::_run_migrations` (heuristic: `audit_applicable` → `audited`, ITR-1/4 → `salaried`, else `non_audited`) — confirmed running correctly against the live DB. Frontend: 3-option `ITR_CATEGORY_OPTIONS`/`ITR_CATEGORY_LABEL` in `ClientsPage.tsx` (exported), replacing the old ITR-1..7 select.
4. ✅ **Ad-hoc tasks, configurable by CA** — `"Adhoc"` added to `COMPLIANCE_TYPE_OPTIONS` in `SettingsPage.tsx` (CA-configurable templates). `TasksPage.tsx`: "Ad-hoc Task" toggle in `CreateTaskDialog` tags the task `adhoc`; ad-hoc tasks render with a distinct accent `Badge` on the kanban card instead of a generic tag chip. **Currently unreachable in the running app — see TasksPage routing gap above.**
5. ✅ **Ad-hoc billing** — `TaskDetailPanel` in `TasksPage.tsx` shows "Bill Client for This Task" (when billable + unbilled) linking to `/billing?client=<id>&title=<task title>`; `BillingPage.tsx` reads those query params on mount and opens `InvoiceFormDialog` prefilled. **Same routing caveat as #4.**
6. ✅ **Billing mismatch / discount handling** — `Invoice` gains `adjustment_amount`, `adjustment_type` (`pre_payment_discount | cash_discount | write_off`), `adjustment_reason`, `adjustment_by`, `adjustment_at`. `total = subtotal + gst_amount - adjustment_amount`. `POST /invoices/{id}/adjustment` writes a `TimelineEntry`. Frontend: "Add discount / adjustment" action + `InvoiceAdjustmentDialog` in `BillingPage.tsx`; discount also shown on the printed receipt (`InvoiceReceipt.tsx`) and PDF/HTML export (`api/invoices.py`).

### Batch 2 — RBAC workflows + GST portal sync
1. ✅ **GST portal redirect + auto-sync** — see "GST filing sync — provider status" above.
2. ✅ **Onboarding approval gate** — `Client.onboarding_status: pending_approval | approved | rejected`. `POST /clients` sets it from the creator's role; `GET /clients` defaults to `onboarding_status=approved` only. Billing fields rejected server-side (403) from non-owner on create/update (`_reject_billing_fields_if_not_owner` in `api/clients.py`). `POST /clients/{id}/approve` (accepts billing at approval time) / `/reject`, both `require_owner`. Frontend: Step 6 of the onboarding wizard hides billing inputs for non-owner; `PendingApprovalDialog` + banner on `ClientsPage.tsx`; `PendingApprovalBanner` on `ClientDetailPage.tsx`.
3. ✅ **Billing approval workflow** — `Invoice.status` machine: `draft → pending_approval → approved → sent → paid` (+ `rejected`). Generic `PATCH /invoices/{id}` blocks setting status to the three approval-only values directly, and blocks non-owner `draft→sent` (owners keep the frictionless direct-send path). `POST /invoices/{id}/submit-for-approval`, `/approve` (owner, can edit line_items/subtotal/gst/adjustment in the same call), `/reject` (owner, optional reason). Frontend: role-aware actions in `BillingPage.tsx`.
4. ✅ **Daily filing-status sync job + error surfacing** — `daily_gst_sync` in `backend/app/jobs/scheduler.py` (cron 01:00). Manual "Sync now" endpoint `POST /gst-filing/{id}/sync`. Frontend (redesigned 2026-07-02): every Filing Hub tab now has a dedicated **Govt Portal column** (`PortalSyncCell` in `FilingHubPage.tsx`) — sync-state chip + sync-now button; the error/details message is deliberately NOT printed in the table — it sits behind an info icon's tooltip so the user opts in to read it. Manual-edit gating: the portal owns "filed" — while sync is healthy the `filed` option is hidden from the status Select and advance/confirm-email to filed are locked; full manual control returns only when sync is failed / not-configured / never-synced (always the case under `ManualGSPAdapter` today, so nothing is locked in practice yet). **Doc-status ownership (same session):** Filing Hub no longer edits `doc_status` at all — no doc Select, no upload dialog (`DocUploadDialog` deleted); it renders a read-only doc chip deep-linking to `/documents?client=<id>` (new query param handled in `DocumentWorkspace.tsx`), and the Documents page gained "File now" per completed service group + a "Go to Filing" header action when the whole checklist is clear. Doc status still gates filing statuses (read-only). GST due dates in that table are derived client-side in `gstDueDate()` mirroring `deadline_engine.py` rules — `GSTFilingCycle` has no due_date column, so keep the two in sync. Same session: `CompliancePage.tsx` list view regrouped into expandable per-client cards (overdue/due-today groups auto-expand; expand/collapse-all in toolbar). Not yet browser click-tested.

Full narrative and the "why" behind key decisions (e.g. the GSP-adapter choice being driven by no finalized GST API provider) is in the auto-memory `cadesk-stakeholder-feedback-2026-07` — check it before touching any of these areas again, since that memory may accumulate newer status notes this file doesn't have yet.

## Memory (auto-memory, persists across sessions — not in this repo)
Located at `~/.claude/projects/-Users-utsavranjan-Projects---Agentic-AI-Project-CAHH/memory/`, indexed by `MEMORY.md` there. Relevant files:
- `cadesk-e2e-flow-status` — original onboarding→docs→filing→billing e2e flow, what's built vs Phase-2.
- `cadesk-build-system` — frontend build mechanics, the `@ledgr/ui` DTS gotcha in more detail.
- `cadesk-stakeholder-feedback-2026-07` — the 2026-07-01 backlog narrative (see above).
- `default-design-system` — full `@ledgr/ui` token spec (applies to all of Utsav's projects by default, not just this one).
These are point-in-time notes, not live state — verify against current code before trusting a specific claim (file:line citations rot fastest).
