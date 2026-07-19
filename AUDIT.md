# AUDIT.md — Repo-wide audit findings (2026-07-19)

> Method: three parallel audit sweeps (backend, frontend + `@ledgr/ui`, repo hygiene/docs/CI/deploy) plus live runs of `tsc -b --noEmit` (frontend + package, both green) and `vitest` (12/12 pass).

## Status — fix pass 2026-07-19

**28 of 33 fixed** (33 = the original 29 + N1–N5 found while fixing).

Verified against a running stack, not just compiled:
- backend **326 tests pass / 0 fail** (was 316 pass / 7 fail), `ruff check .` clean (new gate)
- frontend **31 tests pass** (was 12), `tsc -b` clean, prod build green
- in-browser click-through: login → dashboard → compliance (450 live deadlines), no console errors
- live API: `/api/invoices` → 200 (H1), `/api/ai/backlog-plan` → **503** not 500 (H4),
  expired token → redirect to `/login?expired=1` with auth state cleared (H5)

**5 open.** Two are accepted-by-decision, three need a call that isn't mine to make:

| Item | Status |
| --- | --- |
| **M1** — money as `float` | Needs a data migration on a no-Alembic schema, touching invoice totals. Deliberately **not** rushed at the end of a long session; wrong here means wrong money. Own session. |
| **L3** — portal links are bare UUIDs | Fixing invalidates **every portal link already sent to clients**. Product decision, not a code decision. |
| **N5** — invoice QR via `api.qrserver.com` | Sends firm UPI ID + invoice amounts to a third party. Fix adds a runtime dependency (`qrcode`) — flagged rather than decided. |
| **M5** (partial) | `QueryError` wired into Dashboard, Compliance, Reports (all 5 tabs), WhatsApp, Employee. Smaller agent dialogs remain. |
| **N4** | Dead `ComingSoonPage.tsx` — left in case it's staged for a route. |

**Decided and closed, not silently skipped:** **C1** (demo-only DB left in history)
and **M9** (localStorage kept; hardened with CSP + 8h token + `/auth/refresh`
sliding session instead of a cookie migration) — both chosen by Utsav 2026-07-19.

---

## Critical

- [x] **C1 — SQLite DB committed to git.** `backend/cadesk.db` and `backend/cadesk.db.bak-20260602-234010` are git-tracked (added before the `*.db` ignore rule, so `.gitignore` doesn't help). Contains bcrypt password hashes and seeded firm/client PII (PAN/GSTIN/emails); present across history (`689cafb`, `91cc2c2`, `5bb70cf`, …). Violates the AGENTS.md secrets rule and pollutes every diff with binary churn.
  *Resolved 2026-07-19 — untracked, history retained as accepted risk (Utsav's call).* Both files are now `git rm --cached`'d and correctly matched by `backend/.gitignore:16`, so no future commit picks them up, and the binary churn is gone from diffs. The blobs remain reachable in history.

  **Accepted on the basis that this DB only ever held seeded demo data** — the demo firm, its 8 sample clients, and bcrypt hashes for the three published demo logins (`demo1234` / `staff1234` / `amit1234`, which are documented in the README anyway). Nothing here is a real client's PAN/GSTIN or a real person's password.

  **This stops being acceptable the moment a real client's data is loaded into a local DB.** If that ever happened — or if you're unsure whether it did — the blobs need scrubbing:
  ```bash
  git clone --mirror <remote> ledgr-backup.git   # keep this until you're satisfied
  git filter-repo --path backend/cadesk.db \
                  --path backend/cadesk.db.bak-20260602-234010 --invert-paths
  git push --force --all && git push --force --tags
  ```
  Rewrites every commit SHA: open PRs break and every other clone must be re-cloned, so don't run it casually. Rotate `JWT_SECRET` afterwards if any real session ever used it.

## High

- [x] **H1 — Missing migration for invoice payment fields.** `backend/app/models/invoice.py:25-26` added `payment_method`/`payment_reference` (commit `5bb70cf`) with no `ALTER TABLE` entry in `backend/app/main.py::_run_migrations()` (its `invoices` block covers only the `adjustment_*` fields). Any pre-existing dev/prod DB errors on every invoice SELECT → 500 on all invoice endpoints. This is the exact footgun CLAUDE.md warns about.
  *Fix:* add both `ADD COLUMN` entries to the `invoices` migrations dict.
- [x] **H2 — `backend/requirements-prod.txt` can't boot the app.** Missing `passlib` (`app/core/security.py:4`), `PyJWT` (code does `import jwt`; file ships unused `python-jose` instead), `email-validator` (`EmailStr` in `app/schemas/auth.py`), `python-dateutil` (`app/api/recurring_billing.py:168`, `app/api/document_checklist.py:205`). The file's own header says to use it on Render/Railway — that path fails at import time. Docker works only because the Dockerfile uses `requirements.txt`.
  *Fix:* add the four deps, drop `python-jose` (and see L4 re: `alembic`).
- [x] **H3 — Scheduler runs in every worker.** `RUN_SCHEDULER` defaults `True` (`backend/app/core/config.py:58`); backend Dockerfile CMD runs `--workers 2`; `fly.toml`/`render.yaml` never set it false → `daily_whatsapp_reminders` fires twice (clients double-nudged), `nightly_refresh`/`daily_govt_sync` race against the same rows.
  *Fix:* default it false in multi-worker CMDs, or set the env var explicitly in every deploy config; must run in exactly one process.
- [x] **H4 — Unguarded `call_claude` → uncaught 500s.** `app/api/ai.py:167` (`/backlog-plan`), `:190` (`/draft-reminder`), `:294` (`/document-qa`); `app/api/ai_documents.py:160` (`/analyze-documents`); **plus newly found:** `app/api/messages.py:145` → `app/ai/message_drafter.py:58` (`call_claude` sits outside its try/except). All 500 when `ANTHROPIC_API_KEY` is missing/invalid — and the key has been 401'ing since 2026-07-01 (PROGRESS.md blocker), so these are live 500s. Contrast: `daily_brief.py`/`copilot.py`/`compliance.py:296` degrade gracefully.
  *Fix:* wrap each in try/except → 503 with a clear "AI unavailable" body, matching `parse_notice`.
- [x] **H5 — No mid-session 401 handling in frontend.** `frontend/src/api/client.ts:24-30` throws `ApiError` and nothing catches auth expiry; `lib/query.ts` wires only `MutationCache.onError` (no `QueryCache.onError`); `AuthBootstrap` (`App.tsx:68-90`) checks `/auth/me` once on mount. When the 24h JWT expires mid-session, every query silently 401s and the user sits on a broken app until manual reload.
  *Fix:* on 401 in `request()`, clear the auth store and redirect to login (plus a `QueryCache.onError` toast).
- [x] **H6 — Frontend test coverage near zero.** 3 test files / 12 tests (`lib/name.test.ts`, `lib/format.test.ts`, `features/misc/NotFoundPage.test.tsx`) vs ~20 feature dirs. No coverage of auth flow, RBAC gating, or any mutation.
  *Fix:* start with auth + one MasterDetail feature (clients) as the pattern.
- [x] **H7 — CI never runs the backend test suite or any linter.** `.github/workflows/ci.yml` runs frontend `tsc`+build and a backend import/OpenAPI smoke only; the 321-test pytest suite is never invoked, no ruff/eslint.
  *Fix:* add a pytest job (`ENVIRONMENT=development python -m pytest -q`) and a lint gate.
- [x] **H8 — README.md misleads new contributors.** Wrong demo passwords at lines 138–139 (`Demo@1234`/`Staff@1234`; real seed uses `demo1234`/`staff1234`/`amit1234` — `backend/app/seed/demo_data.py`); claims "Tailwind CSS v4 + shadcn/ui" at line 32 (actual: styled-components + `@ledgr/ui`, explicitly no Tailwind/shadcn); seed command at line 123 omits the required `X-Seed-Token` header.
  *Fix:* one README pass; see also M11 for more drift.

## Medium

- [ ] **M1 — Money stored as `float`.** `app/models/invoice.py:18-20,29` (`subtotal`, `gst_amount`, `total`, `adjustment_amount`), `app/models/client.py:34` (`billing_amount`). Binary rounding accumulates in financial totals.
  *Fix:* migrate to `Numeric`/`Decimal` (needs care with the no-Alembic migration path).
- [x] **M2 — Invoice number uniqueness is check-then-insert.** `app/api/invoices.py:131` guards via SELECT; `app/models/invoice.py:16` has no unique constraint → concurrent creates can duplicate.
  *Fix:* unique index on (`firm_id`, `number`).
- [x] **M3 — `nightly_refresh` has no per-tenant error isolation.** `app/jobs/scheduler.py:14-24`: one failing client/firm aborts the sweep for all remaining tenants; also no explicit commit (relies on callees).
  *Fix:* per-client try/except with logging; continue the loop.
- [x] **M4 — Naive/aware datetime TypeError in `daily_govt_sync`.** `app/jobs/scheduler.py:96` subtracts SQLite-naive `last_synced_at` from an aware `now` → TypeError swallowed by the loop's except, counted as failure; the 6-hour throttle never applies and every event errors each run.
  *Fix:* normalize `last_synced_at` to aware (or both to naive UTC) before subtracting.
- [ ] **M5 — 16 of 25 `useQuery` feature files render no error state** (stuck skeleton/empty UI on fetch failure, no retry): `settings/SettingsPage.tsx`, `settings/WhatsAppSettings.tsx`, `clients/components/ClientCredentialsTab.tsx`, `tasks/TasksPage.tsx`, `admin/EmployeePage.tsx`, all six `agents/*Dialog.tsx`, `compliance/CompliancePage.tsx`, `dashboard/DashboardPage.tsx`, `filing/FilingHubPage.tsx`, `filing/FilingDashboard.tsx`, `filing/CommunicationHistoryPanel.tsx`, `documents/DocumentWorkspace.tsx`, `reports/ReportsPage.tsx`, `whatsapp/WhatsAppPage.tsx`, `communications/ClientMessaging.tsx`.
  *Partially done 2026-07-19:* shared `frontend/src/components/QueryError.tsx` (built on `EmptyState`, message + "Try again" → `refetch`), wired into `DashboardPage` and `CompliancePage`. A global `QueryCache.onError` toast in `lib/query.ts` now covers every other page as a baseline so no read fails silently.

  > ℹ️ **Note for anyone verifying error states in an automated browser — this is NOT a product bug.**
  > Killing the backend and loading a page leaves every query at `status:'pending'` /
  > `fetchStatus:'paused'`, so `isError` never fires and the page shows its *empty* state.
  > Root cause is `query-core/build/modern/retryer.js:42`:
  > ```js
  > const canContinue = () => focusManager.isFocused() && (config.networkMode === "always" || onlineManager.isOnline()) && config.canRun();
  > ```
  > Retry continuation requires the **document to be focused**. The automated browser pane runs with
  > `document.visibilityState === 'hidden'`, so `focusManager.isFocused()` is `false` and every retry
  > parks forever. A real user in a focused tab retries, exhausts `retry: 1`, and lands in
  > `status:'error'` — so `QueryError` renders correctly in production.
  >
  > Two dead ends worth not repeating: `networkMode:'always'` does **not** fix it (focus is a separate
  > `&&` condition) — it was tried and reverted. And `focusManager.setFocused(true)` from a plain
  > `import('/node_modules/.vite/deps/@tanstack_react-query.js')` silently targets a *different module
  > instance* than the app's — Vite dep URLs carry a `?v=<hash>`, and without it you get a second
  > singleton. Use the exact versioned URL from the app's own import, or the override does nothing.
- [x] **M6 — ~143 hardcoded hex literals outside `frontend/src/theme/`.** Worst: `features/filing/FilingDashboard.tsx:9-14,168-169,180` (own `STATUS_COLORS` palette + Recharts fills), `features/billing/InvoiceReceipt.tsx` (58, incl. brand `#114b3f`/`#c8a449`/`#e0c781`), `features/guide/GuidePage.tsx` (17), `features/documents/DocumentWorkspace.tsx` (12), `features/about/AboutPage.tsx` (12), `features/dashboard/DashboardPage.tsx:131-134`. 21 occurrences of the literal brand hexes live outside theme files.
  *Fix:* move to theme tokens; brand colors must come from `theme/tokens.ts` only.
- [x] **M7 — `framer-motion` on the initial-load critical path.** `frontend/src/App.tsx:9` eagerly imports `LoginPage` (the only non-lazy feature page), which is the sole importer of framer-motion.
  *Fix:* `lazy()` it like every other page.
- [x] **M8 — Prod API-base footgun on Vercel.** `frontend/src/api/client.ts:3` falls back to `'/api'`; `vercel.json` rewrites `/(.*)` → `/index.html` with no `/api` proxy rule. Unset `VITE_API_URL` at build time → every API call returns the SPA's HTML.
  *Fix:* fail the build loudly when `VITE_API_URL` is unset in production, or add the rewrite.
- [x] **M9 — JWT + role/firmId in `localStorage`.** `frontend/src/lib/auth.ts:19-25,32-37`, read by `api/client.ts:15,37`. XSS-readable; notable for a multi-tenant CA product holding client financials.
  *Fix (larger):* httpOnly-cookie session; at minimum, document the accepted tradeoff.
- [x] **M10 — Dead/junk files in frontend.** `frontend/refactor.py`, `frontend/refactor2.py` (committed one-off string-replace scripts); `features/coming-soon/ComingSoonPage.tsx` unimported/unrouted.
  *Fix:* delete.
- [x] **M11 — Further README drift.** Line 114 `cp ../.env.example .env` — no `.env.example` exists (only `.env.production.example`); line 195 references a nonexistent `PLAN.md`; "15 SQLModel tables" (actual ~28) and "17 routers" (actual 27 mounted, 29 files); line 118 says dev DB is `backend/ledgr.db` (actual `cadesk.db`).
  *Fix:* fold into the H8 README pass.
- [x] **M12 — CLAUDE.md stale claim: "No CI config found in-repo".** `.github/workflows/` has `ci.yml` + frontend/backend deploy workflows.
  *Fix:* update the Testing section (and describe what CI actually gates — see H7).
- [x] **M13 — FEATURES.md vs README module-list mismatch.** FEATURES.md lists Reports and Credential Manager as core modules; README's "8 Core Modules" omits them; there is no `backend/app/api/reports.py` router (Reports appears to be dashboard-aggregated).
  *Fix:* confirm what Reports actually is, then reconcile both docs.
- [x] **M14 — Backlog/journal contract not being followed.** `Pending.md` stale since 2026-07-02 and partially overtaken (lists as not-yet-done the DocumentsPage/WhatsAppPage redesign that commit `689cafb` already shipped); `PROGRESS.md` had a single entry and — like `AGENTS.md` — is untracked in git despite being the declared sync source for the AI OS; 9 tracked files sat modified/uncommitted for 17 days.
  *Fix:* commit AGENTS.md/PROGRESS.md, reconcile Pending.md (partially done in the audit session), commit or discard the stale working tree.

## Low

- [x] **L1 — Login timing side-channel.** `app/api/auth.py:59`: bcrypt verify runs only for existing users → registered emails distinguishable by response time. Partially mitigated by the rate limiter at `:55`.
  *Fix:* verify against a dummy hash when the user doesn't exist.
- [x] **L2 — `ai_documents.py` doesn't strip the `local/` storage prefix.** `app/api/ai_documents.py:48` does `STORAGE_DIR / storage_path`, but portal/WhatsApp uploads store `local/<firm>/...` (`app/api/portal.py:133`) while files live at `storage/<firm>/...`; `app/api/ai.py:218` handles this with `removeprefix("local/")`. Multi-doc analysis silently degrades for those docs.
  *Fix:* same `removeprefix`.
- [ ] **L3 — Portal PII behind a non-expiring unauthenticated UUID.** `app/api/portal.py` GET routes (`/{client_id}/info`, `/documents`, `/invoices`, `/deadlines`) return PAN, invoices, deadlines keyed only by client UUID — a leaked link is a permanent bearer. Rate-limited, but no expiry/rotation/revocation.
  *Fix:* signed, expiring portal tokens.
- [x] **L4 — Dependency cruft.** `alembic` pinned in `requirements-prod.txt` though the project deliberately has no Alembic; `ci.yml:73` `--no-deps` fallback installs `alembic`+`passlib` inconsistently with the requirements files.
  *Fix:* drop alembic everywhere; make CI install from the same requirements file as prod.
- [x] **L5 — render.yaml secret-rotation coupling.** No `RUN_SCHEDULER` set (fine at 1 instance, silently wrong at >1 — see H3); `WHATSAPP_ENC_KEY` unset while `JWT_SECRET: generateValue: true` → WhatsApp per-firm secrets are encrypted with a JWT_SECRET-derived key, so rotating JWT_SECRET makes them undecryptable.
  *Fix:* pin an explicit `WHATSAPP_ENC_KEY`.
- [x] **L6 — Small frontend nits.** `packages/ledgr-ui/src/interactive/Switch/Switch.tsx:31` focus style (3px 40%-alpha shadow) deviates from the 2px-solid-ring/offset-2 spec used everywhere else; `features/clients/ClientsPage.tsx:1361,1380,1394,1407,1425` five `as any` casts around portal-credential state; `features/clients/ClientDetailPage.tsx:305` clipboard `.then` without `.catch` (unhandled rejection in insecure contexts); `frontend/src/main.tsx:10-16` stale comment + both `@ledgr/ui` GlobalStyles **and** legacy `index.css` reset active simultaneously.

## Found during the fix pass (not in the original sweep)

- [x] **N1 — Tests read the developer's `backend/.env`, including a live Meta API call.** `Settings` loads `.env`, and nothing in `tests/conftest.py` prevented it, so real `META_APP_ID`/`META_APP_SECRET`/`WHATSAPP_ACCESS_TOKEN` were live during the suite. `test_embedded_signup_exchange_unconfigured_returns_400` was making a **real HTTP request to graph.facebook.com** on every run (visible as an `OAuthException` + `fbtrace_id` in the failure output), and 3 tests failed purely because credentials were present when they asserted "not configured". Setting the vars to `""` does not work — `_SkipEmptyEnvSource` (`core/config.py`) deliberately ignores empty env vars. *Fixed:* `LEDGR_IGNORE_DOTENV=1` support in `core/config.py`, set by `conftest.py`, so the suite runs on defaults only.
- [x] **N2 — The frontend CI job could not have been passing.** It ran `npm ci` inside `frontend/`, but `frontend/package-lock.json` contained **no** `@ledgr/ui` entry while `frontend/package.json` requires it, and `packages/ledgr-ui/dist/` (what the app actually imports) is gitignored and never built in CI. *Fixed:* root-level install + `build:ui` first; stale `frontend/package-lock.json` deleted (the root lockfile is authoritative).
- [x] **N3 — Root `.claude/launch.json` pointed at the pre-rename `ca-desk/` paths** and a system Python rather than `backend/.venv`, so neither dev server could start from it. *Fixed.*
- [ ] **N5 — Invoice UPI QR codes are generated by a third party, sending client billing data off-site.** `frontend/src/features/billing/InvoiceReceipt.tsx:16-19` builds the QR by putting the UPI payload in a URL to `https://api.qrserver.com`: the firm's **UPI ID, firm name, invoice amount and invoice number** are sent to an external service on every receipt render, and appear in that service's request logs. For a product holding CA client financials that's a real disclosure, and it's also a availability risk — if qrserver is down or blocked, a core billing artifact renders broken.
  *Fix:* generate the QR locally (e.g. the `qrcode` package → a `data:` URI). That removes the disclosure, makes receipts work offline, and lets `https://api.qrserver.com` be dropped from `img-src` in the CSP. Not done here because it adds a runtime dependency — flagging rather than deciding.
  *Interim:* `api.qrserver.com` and Google Fonts are explicitly allow-listed in `frontend/vercel.json`. **Found only because the new CSP would otherwise have silently broken every invoice receipt** — the same trap applies to any future external asset.
- [ ] **N4 — `frontend/src/features/coming-soon/ComingSoonPage.tsx` is unrouted and unreferenced.** Left in place deliberately: deleting a whole feature page is a bigger call than removing the throwaway `refactor*.py` scripts, and it may be staged for an upcoming route. Delete it if that's not the case.

## Verified non-issues (checked 2026-07-19 — don't re-audit)

- **Multi-tenancy:** every by-id fetch across all ~25 routers is firm-scoped (spot-verified per router). The tenant boundary holds.
- **No SQL injection** — no raw-SQL f-strings outside hardcoded-identifier migration DDL.
- **Uploads** MIME-allowlisted + filename-sanitized (`app/api/documents.py:73-86`).
- **WhatsApp webhook** verifies `X-Hub-Signature-256`, rejects unsigned in production.
- **CORS** refuses `*` in production (`app/core/config.py:165`).
- **No secrets in tracked files** (git grep for key patterns clean — the DB file C1 is the exception).
- **`Dockerfile.web`** correctly builds `@ledgr/ui` before the frontend.
- **Typechecks green** (frontend `tsc -b`, package `type-check`); **all 12 frontend tests pass**.
- **`@ledgr/ui` a11y solid:** focus ring matches spec (`utils/focusRing.ts`), global `:focus-visible` + `prefers-reduced-motion` in `GlobalStyles.tsx`, correct aria on Input/Tooltip/Popover/Switch.
