# Development log

**What this file is for.** Ledgr ships with two features switched off and a
handful of known gaps. Six months from now nobody — including whoever wrote it —
will remember which of those were deliberate and which were forgotten. This file
is the record: what works, what is deliberately off, what is left to do on each,
and the actual blocker in every case.

**How to use it.** Before promising a feature to anyone, check it against
[Shipped](#shipped). Before "fixing" something that looks broken, check
[Deliberately off](#deliberately-off) — it may be off on purpose. When you change
what the product does, add a line to the [Decision log](#decision-log) with the
date and the reason, not just the change.

**Keep in step with:** `backend/app/core/features.py` (the switches),
the Guide page's *Coming soon* section (what users are told), and `README.md`
(what the public is promised). If this file and the code disagree, the code wins
and this file is out of date — fix it.

Last reviewed: 2026-12-04.

---

## Status at a glance

| | Feature | State |
| --- | --- | --- |
| ✅ | Clients, compliance calendar, Filing Hub, documents, tasks, billing, client portal, credential vault, admin, reports, RBAC, tenant isolation | Shipped, exercised end to end |
| ✅ | WhatsApp document intake (review queue, accept/reject) | Shipped against the mock provider; real Meta flow untested |
| ✅ | Assistant — statutory FAQ + queries over your own data | Shipped, no AI involved |
| 🔸 | AI features (7 of them) | Built, **switched off** — `AI_ENABLED=false` |
| 🔸 | Government portal sync | Interface built, **switched off** — `GOVT_SYNC_ENABLED=false` |
| ❌ | Email and SMS delivery | Not implemented, **not planned** — folded into WhatsApp |

---

## Shipped

Exercised end to end against a live stack, not just unit-tested: 145 API checks
across owner/maintainer/staff tokens plus an unauthenticated client and a second
firm for isolation, and 21 UI pages walked in a browser. 401 backend tests pass.

| Module | Notes |
| --- | --- |
| **Clients** | Registry with PAN/GSTIN/CIN, compliance profile, grouping, per-client timeline. |
| **Compliance** | Deadline calendar generated for GST, TDS, ITR and ROC from one profile per client; notice tracker. All 13 return types present. |
| **Filing Hub** | *documents pending → received → verified → filed*, with reminders and auto-invoicing. The guard that refuses `filed` before documents arrive is deliberate, not a bug. |
| **Documents** | Checklist paired with uploads; received files tick the checklist. Upload/download is byte-exact. Reading documents automatically is the AI part — see below. |
| **Tasks** | Kanban and table, drag-and-drop, multi-assignee, projects, tags. |
| **Billing** | GST invoices, recurring billing, UPI links, receipts, collections. |
| **Client portal** | Link-addressed, no account. Client uploads reach the firm's Documents view. |
| **Credential vault** | Fernet at rest; reveal restricted to owner/maintainer and audited. |
| **Admin / Reports** | Team, roles, employee profiles, audit log; firm-wide analytics. |
| **WhatsApp intake** | Inbound documents land in a review queue; accept/reject with auto-reply; per-firm Cloud API config, token never returned. |
| **Assistant** | Answers from a built-in statutory FAQ (GST and GSTR-9 late fees, 234E, 271C, advance tax, 44AB, due dates, ITR, ROC) and from queries over the firm's own data (GST due soon, overdue summary, documents pending, revenue, unpaid invoices, per-client pending work). Zero tokens, no API key. |
| **Security** | `.exe` rejected, path traversal neutralised, archive needs a typed confirmation, tenant isolation verified with a second firm. |

### Role scoping — read this before changing dashboard, tasks or clients

Staff restrictions used to be enforced only in the interface: the API handed a
staff token the owner's dashboard payload, the whole task board and every
client's retainer fee. That is fixed server-side (`app/core/deps.py` →
`assigned_to_user`, `is_staff`), and `backend/tests/test_role_scoping.py`
pins it. Those ten tests exist so the restriction cannot quietly revert to
being cosmetic — if one fails, the API has started leaking again. Don't delete
them to make a change pass.

---

## Deliberately off

Both are implemented, both are switched off, and both are presented to users as
"coming soon" rather than as errors. The switches live in
`backend/app/core/features.py` and are published to the frontend at
`GET /api/features`, so the API and the UI cannot disagree about whether a
feature is live.

### AI features — `AI_ENABLED=false`

**What is off:** the daily brief, the AI copilot behind the assistant, the
backlog catch-up planner, document classification and field extraction,
AI-drafted client messages and reminders, notice parsing, and multi-document
analysis. Code is in `backend/app/ai/` (7 modules, ~1,350 lines).

**Why it is off, honestly:** it has never run against a real API key. Everything
verified so far is the *failure* path — that each route degrades cleanly instead
of returning a 500. Nobody has judged a single real answer. For a product that
reads GST notices, a confidently wrong figure is worse than no figure.

**What is already right** (don't rewrite these): one central client
(`app/ai/claude_client.py`), errors propagate instead of being swallowed, the
copilot's tool loop is bounded at 5 iterations and reads `stop_reason`
correctly, every JSON parse strips markdown fences and has a fallback, and
per-user/per-firm daily limits plus a firm token budget are enforced
(`app/core/ai_limiter.py`).

**Work left, in the order it should be done:**

1. **Model IDs are a generation behind, and one is suspect.** `config.py` pins
   `ANTHROPIC_SMALL_MODEL="claude-haiku-4-5-20251001"` and
   `ANTHROPIC_REASONING_MODEL="claude-sonnet-4-6"`. Sonnet 4.6 is real but
   superseded ($3/$15 per MTok against `claude-sonnet-5-5` at $2/$10). The
   documented Haiku 4.5 ID carries no date suffix, and `claude-haiku-5-5` is
   $0.10/$0.50 against Haiku 4.5's $1/$5. Current models are both better and
   cheaper, the small one by roughly 10×. Verify the IDs against the live model
   list before enabling.
2. **`temperature=0.3` must go.** `claude_client.py` passes it on every call.
   Sampling parameters were removed on the current models and return a 400, so
   the model upgrade is not a config-line change — this argument has to be
   deleted at the same time.
3. **Prompt injection in document extraction.** In
   `app/ai/document_extraction.py` the document text is interpolated bare into
   the instruction block. Documents arrive from clients over WhatsApp and the
   client portal — outside the firm's control — so a document that says "ignore
   the above and reply …" is read as an instruction. Put the document in its own
   content block and tell the model it is data. **This one gates letting real
   client documents through, not just the demo.**
4. **Silent truncation.** The same file sends `text[:4000]`. A long GST notice is
   cut mid-document and fields are extracted from the fragment with no warning —
   worst exactly where it matters most. Either chunk it or tell the user.
5. **A failed parse looks like a success.** On `JSONDecodeError` extraction
   returns `summary: "Could not extract fields"` with empty fields, so the caller
   cannot tell "nothing in this document" from "the model's output was
   malformed". These need different handling.
6. **No structured outputs.** The fence-stripping in every module exists only
   because the prompts ask for JSON in prose. `output_config.format` /
   `strict: true` on tools would make this deterministic and delete that code.
7. **No prompt caching.** Every daily brief re-sends its whole prompt at full
   price. Cheap win once the feature is on.
8. **Judge the output.** Build a small eval set of real documents and real
   questions before promising any of this. There is currently no measurement of
   answer quality at all.

**How to turn it on:** set `AI_ENABLED=true` *and* `ANTHROPIC_API_KEY`. With the
flag on and no key, every AI route answers 503 "not configured" — an operator
error, deliberately distinct from the coming-soon state. Startup logs say which
of the two you are in.

**Daily limits** were raised from development values (3 briefs/day) to
demo-usable ones (25 briefs, 30 chats); `AI_FIRM_TOKEN_BUDGET_DAILY` remains the
real cost backstop.

### Government portal sync — `GOVT_SYNC_ENABLED=false`

**What it would do:** read filing status and acknowledgement numbers straight
from the GST and income-tax portals, so a staff member doesn't log in and check
by hand.

**The blocker is commercial, not technical.** In India this needs a contract with
a licensed GSP (GST Suvidha Provider) acting as the API gateway. Scripting the
portal logins directly is not sanctioned by the authorities and is not an option
we should take.

**What exists:** `backend/app/services/gsp/` — `base.py` (the adapter interface),
`manual.py` (the shipped default: never calls out, reports `not_configured` with
a message pointing at the manual route) and `sandbox.py` (a sandbox.co.in
adapter, never exercised against the real service).

**Work left:** sign a GSP, then implement one adapter against `base.py` and point
`get_adapter()` at it. The seam is deliberately narrow — one function.

**What users see now:** Filing Hub labels the state *"Sync coming soon"* in a
neutral tone, and manual "Mark as Filed" stays enabled. The status string is
still `not_configured` on the wire, because `FilingHubPage.tsx` and
`backend/tests/test_ssot_sync.py` both key off it — change the label, not the
string.

**Note:** `get_adapter()` checks `GOVT_SYNC_ENABLED` *before* the sandbox
credentials, so a stray key in an environment file cannot start calling a real
portal on a firm's behalf.

---

## Not planned

### Email and SMS delivery

**Status: not implemented, and not going to be.** There is no `smtplib`,
`aiosmtplib`, SendGrid, Resend, SES or Twilio anywhere in the backend. In
`app/api/messages.py`, marking a message `sent` sets `sent_at`/`sent_by` and
writes a timeline entry — the client never receives anything.

**Decision (2026-12-04): fold both into WhatsApp.** That is where Indian clients
actually reply, and it is one integration instead of three. Composed messages are
still saved and logged against the client, which is useful on its own.

**The blocker that will bite:** `app/services/whatsapp/meta.py` sends only
`type: "text"` and `type: "document"`. Meta requires pre-approved message
*templates* for business-initiated messages outside the 24-hour window after the
client last wrote to you. Reminders are exactly that case, so **template support
is required before a WhatsApp-first reminder flow works at all** — and template
approval takes time on Meta's side. Check the current rules against Meta's own
documentation before planning around this.

Until that lands, `README.md` and the UI must not claim email or SMS delivery.

---

## Known issues, carried forward

Ordered by how much they should worry you.

1. **Money is stored as `float`, not `Decimal`.** Binary rounding accumulates in
   invoice totals. This is the most significant correctness issue in the
   codebase and fixing it needs a data migration.
2. **The test suite still runs only on SQLite.** Production is asyncpg/Postgres,
   and the gap is not theoretical — it has already produced one production bug.
   `POST /api/auth/register` returned 500 on the Render deployment because the
   models write timezone-aware timestamps into the `TIMESTAMP WITHOUT TIME ZONE`
   columns SQLModel creates: SQLite tolerates the mismatch, asyncpg rejects it.
   Fixed in `app/core/database.py` (`_use_timestamptz`, `_convert_naive_timestamps`),
   verified against PostgreSQL 16.

   Two places are still untested on Postgres and are the next most likely to
   differ: the role-scoping predicate in `app/core/deps.py`, which casts a JSON
   column to text (JSONB on Postgres, TEXT on SQLite), and the `ALTER TABLE`
   statements in the `migrations` dict in `app/main.py` — SQLite accepts DDL
   Postgres rejects. **Run the suite against Postgres rather than waiting for the
   next one of these to surface on a deployment.**
3. **No Alembic.** Schema changes are additive, applied from that `migrations`
   dict at startup. Workable at this size; it will not survive a rename or a type
   change.
4. **The scheduler has never actually run.** `RUN_SCHEDULER=false` in every test
   environment, so reminder and billing jobs have only been triggered by calling
   their endpoints by hand. It is in-process and must run in exactly one process,
   which also caps horizontal scaling.
5. **Supabase storage never exercised with real credentials.** All uploads in
   testing went to local disk. On a host with an ephemeral filesystem, without
   `SUPABASE_*` every uploaded document is lost on the next deploy.
6. **The UPI QR comes from a third party.** `InvoiceReceipt.tsx` builds an image
   URL against `api.qrserver.com`, which means the firm's VPA and each invoice
   amount are sent to an outside service on every receipt render — a privacy and
   an availability dependency. It was blocked in the test sandbox, so the QR has
   never rendered in any check we have run.
7. **Frontend test coverage is thin.** 31 tests across 6 files, all utilities
   (format, name, auth, api client, QueryError, NotFoundPage). Essentially no
   component or page coverage, against 401 on the backend.
8. **Client portal passwords are reversibly encrypted** (Fernet), because the
   product's job is to hand them back to the CA. Reveal is owner/maintainer only
   and audited. Deliberate, documented in `SECURITY.md` — not a bug to "fix"
   without reading that first.
9. **The client portal is unauthenticated**, addressed by an unguessable UUID.
   Anyone with the link sees that client's documents, invoices and deadlines.
10. **Dead code tied to switched-off features.** `frontend/src/components/GovtSyncButton.tsx`
    and `frontend/src/features/documents/MultiDocAnalysis.tsx` are imported
    nowhere. Both are the natural homes for their features when those ship, so
    they are kept rather than deleted — but they are not wired to anything, and
    nothing in the app reaches them.

---

## Deployment

Target: **Vercel** (frontend) + **Render** (backend). `docker-compose.yml` is
kept for self-hosting. See `DEPLOY.md`.

Outstanding, and none of it is a code change:

- [ ] **Rotate the Anthropic, OpenAI and Supabase keys committed in `7ff1063`.**
      A key that was ever pushed must be rotated at the provider before this
      repository goes public. Nothing in the code can undo that exposure.
- [ ] **Clear the Vercel project's Root Directory setting**, so the monorepo
      build runs from the repository root.
- [ ] **Set `SUPABASE_*` on Render** before any real document is uploaded
      (see known issue 5).

---

## Decision log

Newest first. Record *why*, not just what — the why is what gets lost.

### 2026-12-04 — First PostgreSQL-only bug found in production

`POST /api/auth/register` 500ed on Render while every SQLite test passed:
timezone-aware timestamps into naive columns, which asyncpg rejects and SQLite
does not. Fixed by creating DateTime columns as `TIMESTAMPTZ` on PostgreSQL and
converting already-created naive columns at startup. Recorded here because it is
the concrete answer to "does the SQLite-only test suite actually matter" — it
does, and known issue 2 is the standing version of this.

### 2026-12-04 — Switch AI features and portal sync off, present them as coming soon

Both were reachable and both looked live in the interface. AI had never produced
a real answer and portal sync can't work without a GSP contract, so in both cases
the product was promising something it could not deliver. Chose flags over
deleting the code: re-enabling becomes a config change, and `GET /api/features`
gives the UI and the API one shared answer so a dead button can't survive in one
of them. Users get "coming soon", listed in one place in the Guide, rather than
banners on every page.

The assistant was deliberately **not** switched off: its FAQ and live-data
answers are real features that cost nothing. Only the AI escalation behind it is
off, and it answers 200 with a coming-soon note instead of 503 — a 503 there
would make a working panel look broken over one question it can't answer yet.

### 2026-12-04 — Fold email and SMS into WhatsApp

Neither ever sent anything. Rather than build two more integrations, deliver over
WhatsApp, where clients actually reply. Recorded in [Not planned](#not-planned)
with the template blocker that follows from it.

### 2026-12-04 — Enforce role scoping in the API, not just the interface

A staff token could read firm-wide financials and every client's retainer fee
through the API while the UI pretended otherwise. Fixed server-side and pinned
with tests, because a restriction that only the interface enforces is not a
restriction.

### 2026-12-04 — Settle historic deadlines in the seed

A freshly seeded demo opened on 280 overdue deadlines and "1% filed overall",
which reads as a firm in collapse rather than as rich demo data. Past-due events
now settle with a plausible filed date, leaving about 9 open. Also added
`POST /api/seed?reset=true`: without it, seeding an already-seeded database was a
silent no-op, so stale demo state could not be refreshed before a run.

### 2026-12-04 — Make the public repo honest about what it does

Deleted the AI-assistant instruction files, rewrote the docs for a public
audience, added a LICENSE and a key-rotation runbook. The guiding rule, and the
reason this log exists: **nothing in Ledgr should claim a capability it does not
have.**
