# CA-Desk (Ledgr) — Deployment Guide

Primary target: **single VPS via Docker Compose** (PostgreSQL + FastAPI backend +
Caddy edge that serves the SPA, reverse-proxies `/api`, and auto-provisions HTTPS).

> One command brings up the whole stack: `docker compose up -d --build`.

---

## 0. Architecture (what gets deployed)

```
            Internet (:80 / :443)
                  │
            ┌─────▼──────┐   Caddy  (auto-TLS via Let's Encrypt)
            │    web     │   • serves React SPA from /srv (index.html fallback)
            │  (Caddy)   │   • reverse_proxy /api/* → backend:8000
            └─────┬──────┘
                  │ internal docker network
            ┌─────▼──────┐
            │  backend   │   FastAPI + uvicorn (1 worker → unique scheduler)
            │ (FastAPI)  │   • persistent volume → /app/storage (uploaded docs)
            └─────┬──────┘
                  │ asyncpg
            ┌─────▼──────┐
            │     db     │   PostgreSQL 16 (persistent volume → pgdata)
            └────────────┘
```

---

## 1. Prerequisites

- A VPS (Ubuntu 22.04+ recommended), 1 vCPU / 1–2 GB RAM minimum.
- **Docker Engine + Compose plugin** installed:
  ```bash
  curl -fsSL https://get.docker.com | sh
  ```
- A **domain** with a DNS **A record** pointing to the VPS public IP (required for
  automatic HTTPS). You can start with `DOMAIN=localhost` for a local test.
- Open inbound ports **80** and **443** on the VPS firewall.

---

## 2. Configure

```bash
git clone <your-repo> ca-desk && cd ca-desk
cp .env.production.example .env
nano .env            # fill in real values (see below)
```

### 🔴 Rotate secrets first
The repo's git history once contained a `.env`. Treat every previously-committed
secret as compromised and **generate fresh values**:

| Variable | How to set |
|----------|-----------|
| `JWT_SECRET` | `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ANTHROPIC_API_KEY` | regenerate in the Anthropic console |
| `SUPABASE_SERVICE_ROLE_KEY` | rotate in Supabase (only if using Supabase storage) |
| `POSTGRES_PASSWORD` | any strong random string |
| `DOMAIN` | your real domain, e.g. `app.example.com` |
| `BACKEND_CORS_ORIGINS` | `https://app.example.com` |

The backend **refuses to boot** in production with a weak/short `JWT_SECRET` or a
`*`/empty CORS list — this is a safety feature, not a bug.

---

## 3. Launch

```bash
docker compose up -d --build
```

What happens:
1. `db` starts, becomes healthy.
2. `backend` builds, connects to Postgres, **creates all tables on first boot**,
   runs idempotent migrations, starts the scheduler.
3. `web` builds the monorepo (`@ledgr/ui` → SPA), Caddy obtains a TLS cert for your
   `DOMAIN` and starts serving.

Check status:
```bash
docker compose ps
docker compose logs -f backend     # watch backend boot
curl -k https://localhost/api/health   # → {"status":"ok"}
```

---

## 4. First use

Open `https://<your-domain>` and **register your firm** (sign-up screen). The first
user becomes the firm **owner**. No manual seeding is required.

*(Optional)* to load demo data, set `SEED_TOKEN=<random>` in `.env`, restart, and:
```bash
curl -X POST https://<domain>/api/seed -H "X-Seed-Token: <random>"
```
Remove `SEED_TOKEN` afterwards.

---

## 5. Operations

| Task | Command |
|------|---------|
| View logs | `docker compose logs -f [backend\|web\|db]` |
| Restart a service | `docker compose restart backend` |
| Stop everything | `docker compose down` (keeps volumes/data) |
| Update & redeploy | `git pull && docker compose up -d --build` |
| Backup database | `docker compose exec db pg_dump -U ledgr ledgr > backup_$(date +%F).sql` |
| Restore database | `cat backup.sql \| docker compose exec -T db psql -U ledgr ledgr` |
| Backup documents | `docker run --rm -v ca-desk_storage:/s -v $PWD:/b alpine tar czf /b/storage.tgz -C /s .` |

**Persistent data** lives in named volumes: `pgdata` (database), `storage`
(uploaded documents), `caddy_data` (TLS certs). `docker compose down` keeps them;
`docker compose down -v` **deletes** them — don't do that in production.

---

## 6. Scaling notes

The default runs the backend with **one uvicorn worker** so the in-process
APScheduler stays unique. To scale the API:

1. Set `RUN_SCHEDULER=false` on the API service and raise `--workers` / add replicas.
2. Add **one** dedicated scheduler service from the same image with
   `RUN_SCHEDULER=true` and a no-traffic command.

This prevents duplicate reminders/billing runs.

---

## 7. Hardening checklist

- [ ] Secrets rotated; `.env` present only on the server (never committed).
- [ ] `ENVIRONMENT=production` (enables the boot-time secret guard).
- [ ] Firewall: only 80/443 (and SSH) open; Postgres is **not** published.
- [ ] DNS A record set; HTTPS cert issued (check `docker compose logs web`).
- [ ] Automated `pg_dump` backup (cron) + off-server copy.
- [ ] For durable object storage across servers, configure Supabase Storage
      (otherwise documents live on the VPS `storage` volume — back it up).

---

## 8. Alternative: managed platforms (Vercel + Render)

The repo also ships `render.yaml` (backend) and `frontend/vercel.json` (SPA) for a
split managed deploy. Set `VITE_API_URL` (Vercel) to the Render `/api` URL and
`BACKEND_CORS_ORIGINS` (Render) to the Vercel origin. The same secret-rotation rule
applies. The Docker Compose path above is recommended for a self-hosted VPS.
