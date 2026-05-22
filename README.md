# CA-Desk

AI-powered practice workspace for Indian Chartered Accountants: clients, compliance deadlines, tasks, documents, billing, settings, audit logs, and a firm-scoped AI assistant.

## Stack

- Frontend: React 18, TypeScript, Vite, Tailwind CSS, shadcn-style components, TanStack Query, Zustand, React Router v6.
- Backend: Python 3.11+, FastAPI, SQLModel, Pydantic v2, APScheduler.
- Database: Supabase PostgreSQL in production. Local SQLite can be used for demos.
- Storage: Supabase Storage bucket named `documents`.
- AI: Anthropic Claude API with deterministic fallbacks for demo use when the key is unavailable.

## Local Setup

1. Backend:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
uvicorn app.main:app --reload
```

For local SQLite, set `DATABASE_URL=sqlite+aiosqlite:///./cadesk.db` in `backend/.env`.

2. Seed demo data:

```bash
curl -X POST http://127.0.0.1:8000/api/seed
```

Demo login:

- Email: `demo@cadesk.in`
- Password: `demo1234`

3. Frontend:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Required Environment

See [.env.example](.env.example).

Production values:

- `DATABASE_URL`: Supabase Postgres asyncpg URL.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- `ANTHROPIC_API_KEY`.
- `JWT_SECRET`: rotate to a long random value before deployment.
- `BACKEND_CORS_ORIGINS`: set to the deployed frontend origin only.

To rotate Anthropic keys, create a new key in the Anthropic console, update the backend host environment variable, redeploy/restart the backend, then revoke the old key.

## Deployment

- Supabase: create a project, copy the Postgres connection string, create a private Storage bucket named `documents`, and optionally enable RLS as defense in depth.
- Render/Railway: deploy `backend/`, install `requirements.txt`, start with `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- Vercel: deploy `frontend/`, set `VITE_API_URL=https://your-backend.example.com/api`.

## Safety Notes

- All app data is scoped by `firm_id` from the authenticated user.
- Owners can archive or hard-delete client data through two-step confirmation; hard delete writes an `AuditLog`.
- The assistant is read-only by default. Destructive actions, filing, and sending messages are out of scope.
- Statutory dates and AI extractions are advisory. Always verify against official GST, MCA, and Income Tax portals before filing.

## MVP Limitations / Roadmap

Out of scope for this MVP: direct government e-filing, DSC handling, payment gateway, client portal/login, automatic WhatsApp/email sending, native mobile app, and multi-language support.

Scale path: move APScheduler jobs to Celery or cloud cron, add Alembic-managed migrations, strengthen Supabase RLS policies, add India data residency options, add e-filing integrations, and build a client-facing portal.
