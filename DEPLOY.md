# Ledgr — Deployment Guide

> All free tiers. No credit card required.

---

## Architecture

```
GitHub Repo
    │
    ├── Push to main ──► GitHub Actions CI (type-check + build)
    │                         │
    │              ┌──────────┴──────────┐
    │              ▼                     ▼
    │         Vercel (frontend)    Render (backend API)
    │         ledgr.vercel.app     ledgr-api.onrender.com
    │                                    │
    │                              Supabase (PostgreSQL + Storage)
    │                              db.PROJECT.supabase.co
```

---

## Step 1 — Supabase (Database)

1. Go to [supabase.com](https://supabase.com) → **New Project**
2. Choose **ap-south-1 (Singapore)** region (closest to India)
3. Set a strong database password, save it
4. After creation, go to **Project Settings → Database**
5. Copy the **Connection string** (URI tab) — looks like:
   ```
   postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres
   ```
   Replace with the asyncpg driver:
   ```
   postgresql+asyncpg://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres
   ```
6. Go to **Project Settings → API** — copy:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (under Service Role)
7. Go to **Storage** → **New Bucket** → name it `documents`, set to **Private**

---

## Step 2 — GitHub

1. Create a new GitHub repository (can be private)
2. In the project root:
   ```bash
   cd "ca-desk"
   git init
   git add .
   git commit -m "feat: initial Ledgr commit"
   git remote add origin https://github.com/YOUR_USERNAME/ledgr.git
   git branch -M main
   git push -u origin main
   ```

---

## Step 3 — Render (Backend API)

1. Go to [render.com](https://render.com) → Sign up with GitHub
2. **New → Web Service** → Connect your GitHub repo
3. Configure:
   - **Name:** `ledgr-api`
   - **Root Directory:** `backend`
   - **Runtime:** `Python 3`
   - **Build Command:** `pip install --upgrade pip && pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Plan:** Free
4. Under **Environment Variables**, add:
   ```
   DATABASE_URL          = postgresql+asyncpg://postgres:PWD@db.PROJECT.supabase.co:5432/postgres
   JWT_SECRET            = (click Generate — use a random 64-char string)
   JWT_ALGORITHM         = HS256
   JWT_EXPIRE_MINUTES    = 1440
   ANTHROPIC_API_KEY     = sk-ant-...
   ANTHROPIC_SMALL_MODEL = claude-haiku-4-5-20251001
   ANTHROPIC_REASONING_MODEL = claude-sonnet-4-6
   BACKEND_CORS_ORIGINS  = https://YOUR-APP.vercel.app
   ENVIRONMENT           = production
   SUPABASE_URL          = https://PROJECT.supabase.co
   SUPABASE_ANON_KEY     = eyJ...
   SUPABASE_SERVICE_ROLE_KEY = eyJ...
   ```
5. Click **Create Web Service** → wait ~3 min for first deploy
6. Copy your backend URL: `https://ledgr-api.onrender.com`
7. Test: `curl https://ledgr-api.onrender.com/api/health`
   ```json
   {"status":"ok","service":"Ledgr API"}
   ```
8. Seed demo data (first time only):
   ```bash
   curl -X POST https://ledgr-api.onrender.com/api/seed
   ```

> ⚠️ **Free tier note:** Render free tier spins down after 15 min of inactivity.
> First request after idle takes ~30s to wake up. Upgrade to Starter ($7/mo) for always-on.

---

## Step 4 — Vercel (Frontend)

1. Go to [vercel.com](https://vercel.com) → Sign up with GitHub
2. **Add New → Project** → Import your GitHub repo
3. Configure:
   - **Framework Preset:** Vite
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Under **Environment Variables**, add:
   ```
   VITE_API_URL = https://ledgr-api.onrender.com/api
   ```
5. Click **Deploy** → wait ~2 min
6. Your app is live at `https://ledgr-XXXXX.vercel.app`

---

## Step 5 — GitHub Actions Secrets

Go to your GitHub repo → **Settings → Secrets and variables → Actions**

### Required secrets:
| Secret | Value |
|--------|-------|
| `VITE_API_URL` | `https://ledgr-api.onrender.com/api` |
| `VERCEL_TOKEN` | From [vercel.com/account/tokens](https://vercel.com/account/tokens) |
| `VERCEL_ORG_ID` | From `.vercel/project.json` after `npx vercel link` |
| `VERCEL_PROJECT_ID` | From `.vercel/project.json` after `npx vercel link` |
| `RENDER_DEPLOY_HOOK_URL` | Render dashboard → Service → Deploy Hook |

### Get Vercel IDs:
```bash
cd frontend
npx vercel link   # follow prompts — links to your Vercel project
cat .vercel/project.json
# {"orgId":"team_xxx","projectId":"prj_yyy"}
```

---

## Step 6 — Verify CI/CD pipeline

1. Push any change to `main`:
   ```bash
   git commit -am "test: trigger pipeline"
   git push
   ```
2. Go to GitHub → **Actions** tab
3. You should see 3 workflows running:
   - ✅ **CI** — TypeScript check + build verification
   - ✅ **Deploy Frontend → Vercel**
   - ✅ **Deploy Backend → Render**

---

## Domains (Optional)

To use a custom domain like `app.ledgr.io`:

**Vercel:**
1. Vercel Project → **Settings → Domains** → Add `app.ledgr.io`
2. Add CNAME record at your DNS provider: `app → cname.vercel-dns.com`

**Render:**
1. Render Service → **Settings → Custom Domains** → Add `api.ledgr.io`
2. Add CNAME record: `api → ledgr-api.onrender.com`
3. Update `BACKEND_CORS_ORIGINS` to `https://app.ledgr.io`
4. Update `VITE_API_URL` in Vercel to `https://api.ledgr.io/api`

---

## Quick Reference

| | Local | Production |
|---|---|---|
| Frontend | `http://localhost:5173` | `https://YOUR.vercel.app` |
| Backend | `http://localhost:8000` | `https://ledgr-api.onrender.com` |
| API Docs | `http://localhost:8000/docs` | `https://ledgr-api.onrender.com/docs` |
| Database | `backend/cadesk.db` (SQLite) | Supabase PostgreSQL |
| Files | `backend/storage/` | Supabase Storage |

---

## Costs

| Service | Free Tier | Paid (if needed) |
|---|---|---|
| Vercel | 100GB bandwidth, unlimited deploys | $20/mo Pro |
| Render | 750h/mo, spins down on idle | $7/mo Starter (always-on) |
| Supabase | 500MB DB, 1GB Storage, 2GB bandwidth | $25/mo Pro |
| Anthropic | Pay-per-use (no free tier) | ~$1-5/mo light usage |
| GitHub | Unlimited public, 2000 min CI/mo private | $4/mo Teams |

**Total free cost: $0/mo** (except Anthropic API calls)

