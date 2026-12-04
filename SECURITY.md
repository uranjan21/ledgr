# Security

Ledgr holds a CA firm's client list, PANs and GSTINs, statutory filing history,
invoices, uploaded documents, and — if the firm chooses to use the vault —
government-portal logins. This document states what is protected, what is
deliberately not, and how to report a problem.

## Reporting a vulnerability

Open a [private security advisory](https://github.com/uranjan21/ledgr/security/advisories/new)
on the repository. Please do not open a public issue for anything exploitable.

Include what you did, what happened, and what you expected. A proof of concept
against your own instance is welcome; please do not test against anyone else's.

This is a personal project with no SLA. Expect a first response within a week.

---

## Security model

### Multi-tenancy

Every table carries a `firm_id`, and every query filters on the `firm_id` taken
from the caller's JWT — never from a request parameter. This is the single
invariant the whole product rests on, and each router has tests asserting that a
request authenticated as firm A cannot read or mutate firm B's rows.

If you contribute a route, it needs `Depends(get_firm_id)` and a `.where(...
firm_id == firm_id)` clause. A route without one is a cross-tenant data leak,
not a style problem.

### Authentication

- JWT, HS256, 8-hour expiry. `POST /api/auth/refresh` slides the window for an
  active session, so an abandoned token still dies on schedule.
- Passwords are bcrypt-hashed via passlib.
- Login verifies against a dummy hash when the email is unknown, so response
  time does not reveal which addresses are registered.
- `/api/auth/login` and `/api/auth/register` are IP-rate-limited
  (`AUTH_RATE_LIMIT_PER_MIN`, default 10/min).

**The token is stored in `localStorage`**, which means any successful XSS can
read it. This is a deliberate tradeoff, not an oversight: the alternative is an
httpOnly-cookie session, which brings CSRF handling and a cross-origin cookie
setup. It is mitigated by a short token lifetime and a strict Content-Security-Policy
(`script-src 'self'`, no `unsafe-eval`, no `unsafe-inline` for scripts).
If you are deploying this for a firm with a meaningful threat model, moving to
cookie sessions is the first change to make.

### Roles

`owner` > `maintainer` > `staff`, enforced server-side by `require_owner` and
`require_maintainer_plus` in `app/core/deps.py`. The frontend hides controls a
role cannot use, but the API is what enforces it — the UI check is ergonomics.

### Secrets at rest

Per-firm WhatsApp tokens and per-client portal passwords are encrypted with
Fernet (AES-128-CBC + HMAC). The key comes from `WHATSAPP_ENC_KEY`, or is derived
from `JWT_SECRET` if that is unset.

> **Set `WHATSAPP_ENC_KEY` explicitly in production.** If it is derived from
> `JWT_SECRET`, rotating `JWT_SECRET` makes every stored secret permanently
> undecryptable. Generate it once and never change it:
>
> ```bash
> python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
> ```

### Uploads

Uploads are size-capped (`UPLOAD_MAX_BYTES`, 25 MB), restricted to an explicit
MIME allowlist, and stored under a UUID-prefixed sanitised filename. All storage
keys go through `app/core/storage.py`, which rejects `..`, absolute paths and
drive letters before any path is built.

Note the MIME allowlist trusts the declared `Content-Type` rather than sniffing
the file's magic bytes, so a file's declared type is not proof of its contents.
Files are never executed or rendered as HTML — they are served with their stored
content type and `Content-Disposition`.

### Other measures

- The catch-all exception handler returns a generic 500; stack traces, file
  paths and library versions are logged server-side, never sent to the client.
- CORS is an explicit origin allowlist. The app refuses to boot in production
  with `*` or an empty list, or with a default or short `JWT_SECRET`. CI asserts
  that this guard still fires.
- `POST /api/seed` requires a matching `X-Seed-Token` in every environment and is
  disabled entirely in production unless `SEED_TOKEN` is set.
- Destructive actions (deleting a client) require typing the client's name and
  write an `AuditLog` entry.
- Revealing a stored portal credential requires maintainer+ and is audited.
- The `/api/portal/*` routes are rate-limited per IP (30/min, 5/min for uploads).

---

## Known risks, accepted deliberately

These are real. They are listed rather than hidden so you can decide whether they
are acceptable for your deployment.

### The client portal is unauthenticated

`/portal/:client_id` is a capability URL: the client's UUID is the only secret.
Anyone holding the link can see that client's documents, invoices and deadlines,
and upload files. There is no password, no expiry, and no revocation short of
archiving the client.

A v4 UUID is not guessable, so the exposure is link leakage — a forwarded
message, a shared screen, a referrer header. Fixing it properly means signed,
expiring tokens, which invalidates every link already sent to a client. If you
are deploying this for real clients, do that first.

### Portal passwords are stored reversibly

The credential vault exists so a CA can retrieve a client's GST or e-filing
password. That requires reversible encryption — hashing would defeat the
feature. Consequences:

- Anyone with the Fernet key and a database dump can decrypt every stored password.
- Any owner or maintainer in the firm can reveal any of them (audited, but not prevented).

The vault is optional. If your threat model does not tolerate this, do not use it.

### Money is stored as `float`

`Invoice.subtotal`, `gst_amount`, `total`, `adjustment_amount` and
`Client.billing_amount` are floats. Binary rounding accumulates across invoice
totals. This is a correctness bug in financial data; migrating to `Numeric`
needs a data migration on a schema with no migration tool.

### The invoice QR code is generated by a third party

Invoice receipts build their UPI QR by requesting `api.qrserver.com` with the
firm's UPI ID and the invoice amount, disclosing that data to a third party and
making a core artifact depend on an external service. Generating it locally would
remove both problems.

### Self-registration is open

`POST /api/auth/register` creates a firm and an owner with no email verification,
rate-limited only by IP. A public deployment will accumulate junk firms. Put it
behind an invite or a verification step before advertising the URL.

---

## Deploying safely

Before a public deployment:

- [ ] `JWT_SECRET` — 32+ random bytes, unique to the environment
- [ ] `BACKEND_CORS_ORIGINS` — the exact frontend origin, no wildcard
- [ ] `WHATSAPP_ENC_KEY` — generated once, stored somewhere you will not lose it
- [ ] `SUPABASE_*` — set if the host has an ephemeral filesystem, or uploads are lost
- [ ] `SEED_TOKEN` — unset in production unless you want the demo endpoint reachable
- [ ] `ENVIRONMENT=production` — this is what activates the boot-time config guard
- [ ] TLS terminated in front of the app (Vercel and Render do this; Caddy does it in the compose stack)
- [ ] `RUN_SCHEDULER=true` on **exactly one** process, or clients get duplicate reminders

### Secrets in git history

This repository's history contains a `backend/.env` committed in the initial
commit and deleted later. It held a live Anthropic key, an OpenAI key and
Supabase credentials. It also contains a SQLite snapshot with bcrypt hashes for
the published demo logins.

**Those keys must be treated as compromised and rotated**, whether or not the
history is rewritten. Deleting a file in a later commit does not remove the blob.

To remove the blobs from history — destructive, rewrites every commit SHA, breaks
open PRs and requires everyone to re-clone:

```bash
# Keep this backup until you are certain the rewrite is correct.
git clone --mirror https://github.com/uranjan21/ledgr.git ledgr-backup.git

pip install git-filter-repo
git filter-repo \
  --path backend/.env \
  --path backend/cadesk.db \
  --path backend/cadesk.db.bak-20260602-234010 \
  --invert-paths

git push --force --all
git push --force --tags
```

Then rotate `JWT_SECRET` (any session issued under the old one stays valid until
it does), and revoke the exposed Anthropic, OpenAI and Supabase keys at their
providers. Revoking is the part that actually matters; the history rewrite only
stops future readers.
