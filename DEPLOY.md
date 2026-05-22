# Ledgr — Deployment Guide

> All free tiers. Frontend is live. Backend deployment in progress.

---

## Current Status

| Service | Platform | Status | URL |
|---|---|---|---|
| **Frontend** | Vercel | ✅ **LIVE** | https://ledgr-app-mu.vercel.app |
| **Backend** | Render | 🔄 Build failing | See §3 below |
| **Database** | SQLite (local) / Supabase (prod) | ⏳ Pending | — |

---

## Architecture

```
GitHub (uranjan21/ca-desk)
        │
        ├── Push to main ──► GitHub Actions CI (type-check + build + import validation)
        │                              │
        │                   ┌──────────┴──────────┐
        │                   ▼                     ▼
        │             Vercel (frontend)     Render (backend)
        │           ledgr-app-mu.vercel.app  ledgr-api.onrender.com
        │                                          │
        │                                    Supabase (PostgreSQL + Storage)
```

---

## Step 1 — Supabase (Database + Storage)

1. Go to [supabase.com](https://supabase.com) → **New Project**
2. Region: **ap-south-1 (Singapore)** for India
3. After creation, go to **Project Settings → Database → URI tab**
4. Copy the connection string and replace `postgresql://` with `postgresql+asyncpg://`
   ```
   postgresql+asyncpg://postgres:PASSWORD@db.PROJECT.supabase.co:5432/postgres
   ```
5. **Project Settings → API** — copy:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
6. **Storage → New Bucket** → name `documents` → set to **Private**

---

## Step 2 — Frontend (Vercel) ✅ Already deployed

The frontend is live at: **https://ledgr-app-mu.vercel.app**

To redeploy manually:
```bash
cd frontend
vercel --prod
```

To update the backend URL once Render is live:
```bash
vercel env rm VITE_API_URL production
vercel env add VITE_API_URL production     # enter: https://YOUR-RENDER-URL/api
vercel --prod
```

---

## Step 3 — Backend (Render) 🔄

### Why builds are failing
Render's free Python native runtime uses Heroku buildpacks on Ubuntu 22.04. Several packages in the original requirements need Rust/C compilation tools that aren't available:
- ~~`uvicorn[standard]`~~ → pulls in `uvloop` (Cython) + `httptools` (C)
- ~~`python-jose[cryptography]`~~ → pulls in `cryptography` (Rust)
- ~~`asyncpg`~~ → needs `libpq-dev` headers
- ~~`weasyprint`~~ → needs `libpango`, `libcairo` system libs

Current `requirements.txt` uses only pure-Python packages / manylinux pre-built wheels.

### Option A — Connect via Render Dashboard (Recommended)
1. Go to [dashboard.render.com](https://dashboard.render.com)
2. **New → Web Service** → Connect GitHub → select `uranjan21/ca-desk`
3. Settings:
   - **Root Directory:** `backend`
   - **Runtime:** Python 3
   - **Build Command:** `pip install --upgrade pip && pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Add environment variables (see §4)
5. Deploy

### Option B — Fix compilation via Docker
```bash
# In backend/Dockerfile, change the base image to include system libs:
FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libffi-dev libssl-dev
```
Then on Render: set **Runtime** to **Docker** instead of Python.

### Required Environment Variables for Render
```
DATABASE_URL          = postgresql+asyncpg://postgres:PWD@db.PROJ.supabase.co:5432/postgres
JWT_SECRET            = (generate: python3 -c "import secrets; print(secrets.token_hex(64))")
JWT_ALGORITHM         = HS256
JWT_EXPIRE_MINUTES    = 1440
ANTHROPIC_API_KEY     = sk-ant-...
ANTHROPIC_SMALL_MODEL = claude-haiku-4-5-20251001
ANTHROPIC_REASONING_MODEL = claude-sonnet-4-6
BACKEND_CORS_ORIGINS  = https://ledgr-app-mu.vercel.app
ENVIRONMENT           = production
SUPABASE_URL          = https://PROJECT.supabase.co
SUPABASE_ANON_KEY     = eyJ...
SUPABASE_SERVICE_ROLE_KEY = eyJ...
```

### After successful backend deploy
```bash
# Seed demo data (once):
curl -X POST https://YOUR-RENDER-URL/api/seed

# Test health:
curl https://YOUR-RENDER-URL/api/health
# Expected: {"status":"ok","service":"Ledgr API"}
```

---

## Step 4 — GitHub Actions Secrets

Go to **GitHub repo → Settings → Secrets and variables → Actions**

| Secret | Value |
|---|---|
| `VITE_API_URL` | `https://YOUR-RENDER-URL/api` |
| `VERCEL_TOKEN` | From vercel.com/account/tokens |
| `VERCEL_ORG_ID` | From `frontend/.vercel/project.json` → `orgId` |
| `VERCEL_PROJECT_ID` | From `frontend/.vercel/project.json` → `projectId` |
| `RENDER_DEPLOY_HOOK_URL` | Render dashboard → Service → Deploy Hooks |

Vercel IDs from this project:
```
VERCEL_ORG_ID     = team_ES9y9jrR8zuCbFx1mDXImNQu
VERCEL_PROJECT_ID = prj_NNO7jlhOLBn7y3X6wVbdynEaQn7F
```

---

## Local Development

```bash
# Backend
cd backend
pip3 install -r requirements.txt
cp ../.env.example .env      # set ANTHROPIC_API_KEY + JWT_SECRET
python3 -m uvicorn app.main:app --reload --port 8000
curl -X POST http://localhost:8000/api/seed   # seed demo data once

# Frontend  
cd frontend
npm install
npm run dev                  # → http://localhost:5173
```

Demo login: `demo@cadesk.in` / `Demo@1234`

---

## Costs

| Service | Free Tier | When to upgrade |
|---|---|---|
| Vercel | 100GB/mo bandwidth, unlimited deploys | When prod traffic exceeds limits |
| Render | 750h/mo, spins down on idle | $7/mo Starter for always-on |
| Supabase | 500MB DB, 1GB Storage | $25/mo Pro for more capacity |
| Anthropic | Pay-per-use | ~$1–5/mo light usage |
| GitHub Actions | 2000 min/mo free | — |

**Total monthly cost: ~$0 + Anthropic API usage**
