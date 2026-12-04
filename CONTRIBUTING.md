# Contributing to Ledgr

Thanks for looking. Issues and pull requests are both welcome.

## Getting set up

See [Running it locally](README.md#running-it-locally). Two things catch
everyone the first time:

1. **Install from the repo root.** This is an npm-workspaces monorepo; `npm ci`
   inside `frontend/` cannot resolve the `@ledgr/ui` workspace dependency.
2. **Build the design system before the frontend.** `frontend` imports
   `@ledgr/ui` from its built `dist/`, which is gitignored. After editing
   anything under `packages/ledgr-ui/src/`, run `npm run build:ui` **and restart
   the Vite dev server** — Vite pre-bundles dependencies and will not pick the
   change up otherwise.

## Before you open a pull request

```bash
# Backend
cd backend && ENVIRONMENT=development python -m pytest -q && ruff check .

# Frontend
cd frontend && npx tsc -b --noEmit && npx eslint . && npm test -- --run

# Design system
npm run type-check --workspace @ledgr/ui
```

CI runs exactly these. Commit messages follow
[Conventional Commits](https://www.conventionalcommits.org/) — `feat:`, `fix:`,
`refactor:`, `chore:`, `test:`, `docs:`.

## Conventions that are not negotiable

### Every query is scoped by `firm_id`

Ledgr is multi-tenant. A route reads the firm from the caller's JWT via
`Depends(get_firm_id)` and every query filters on it:

```python
@router.get("/things")
async def list_things(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    q = select(Thing).where(Thing.firm_id == firm_id)
```

Never take a `firm_id` from a path or query parameter. A route missing this
clause is a cross-tenant data leak. Add a test that a user in firm A gets a 404
for firm B's row — every existing router has one to copy.

### Adding a database column takes two edits

There is no Alembic. Schema changes are additive only:

1. Add the field to the SQLModel class. That covers **new tables**, which
   `SQLModel.metadata.create_all` picks up at startup.
2. For a **new column on an existing table**, also add an `ALTER TABLE ... ADD
   COLUMN` entry to the `migrations` dict in `app/main.py::_run_migrations()`.

Skip step 2 and every existing database — yours, and every deployment — returns
a 500 on any query touching that model. This has bitten the project before.

If you need to rename a column or change its type, say so in the issue first.
The additive path does not cover it and it needs a real plan.

### Blob storage goes through `app/core/storage.py`

Do not write to `storage/` directly. `save`/`load`/`delete` handle the local disk
plus Supabase mirror, the two historical key formats, and path-traversal
rejection. Writing around it is how uploads end up unreadable or lost on redeploy.

### Colours come from the theme

Brand values live in `frontend/src/theme/`. `@ledgr/ui` deliberately holds only
structural tokens — typography, spacing, shadows, motion — so the package stays
reusable and a rebrand never touches it. No hex literals in feature code.
Recharts cannot read the theme, so chart colours come from
`frontend/src/theme/chartColors.ts`.

### AI calls degrade, they do not fail

Every `call_claude` site is wrapped so a missing or invalid `ANTHROPIC_API_KEY`
produces a `503` with a clear message, not a `500`. The app has to stay fully
usable with no key configured. Match `daily_brief.py` or `copilot.py` if you add
a new one, and respect the `AI_LIMIT_*` budgets.

## Where help is most useful

Roughly in order of value:

- **Frontend tests.** 6 test files against 22 feature areas. The auth flow and
  the API client are covered; almost nothing else is. `src/api/client.test.ts`
  and `src/lib/auth.test.ts` are the patterns to follow.
- **Money as `Decimal`.** Invoice totals are `float` today. This needs a data
  migration on a schema with no migration tool, so bring a plan before code.
- **Signed portal links.** The client portal is addressed by a bare UUID with no
  expiry (see [SECURITY.md](SECURITY.md)). Fixing it invalidates every link
  already sent, so it needs a transition path, not just a token scheme.
- **Local QR generation.** Invoice receipts currently disclose the firm's UPI ID
  and invoice amounts to `api.qrserver.com`.
- **Working down the eslint warnings.** 22 remain, mostly one rule flagging the
  "seed a dialog's form state from the row being edited" pattern. The fix is
  per-form and needs focus and scroll behaviour checked each time; see the
  rationale in `frontend/eslint.config.js`.
- **A real GSP adapter.** `app/services/gsp/` defines the interface and
  `get_adapter()` is the single swap point. Do not attempt to automate logins to
  gst.gov.in directly — OTP and CAPTCHA aside, it is not sanctioned by the
  authorities. Use a licensed GSP.

## Reporting bugs

Include what you did, what happened, what you expected, and whether you were on
SQLite or PostgreSQL. For anything security-relevant, follow
[SECURITY.md](SECURITY.md) instead of opening a public issue.
