# CA-Desk — AI-Powered Practice Management for Chartered Accountants

A production-quality, full-stack SaaS workspace for Indian CAs to manage clients, compliance deadlines, documents, tasks, billing, and AI agents — all in one place.

---

## 🏗 Tech Stack

| Layer | Choice |
|---|---|
| Frontend | React 18 + TypeScript + Vite |
| UI | Tailwind CSS v4 + shadcn/ui + lucide-react |
| State | TanStack Query + Zustand |
| Routing | React Router v6 |
| HTTP | Native Fetch (typed `apiClient`) |
| Backend | Python 3.12 + FastAPI |
| ORM | SQLModel (SQLAlchemy + Pydantic) |
| Database | **SQLite** (local dev) / **PostgreSQL** via Supabase (prod) |
| Auth | FastAPI JWT (bcrypt + python-jose) |
| AI | Anthropic Claude API (`claude-sonnet-4-6` + `claude-haiku-4-5`) |
| Background jobs | APScheduler (nightly deadline refresh) |
| Doc parsing | pdfplumber + python-docx + openpyxl |
| Deploy | Frontend → Vercel · Backend → Render/Railway · DB → Supabase |

---

## 🚀 Quick Start (Local)

### Prerequisites
- Python 3.11+  
- Node.js 18+  
- An [Anthropic API key](https://console.anthropic.com)

### 1. Backend

```bash
cd ca-desk/backend
pip3 install -r requirements.txt
cp ../.env.example .env          # fill in ANTHROPIC_API_KEY + JWT_SECRET
python3 -m uvicorn app.main:app --reload --port 8000
```

SQLite tables are auto-created on first start.  
**Seed the demo firm** (8 clients, tasks, compliance events, invoices):

```bash
curl -X POST http://localhost:8000/api/seed
```

### 2. Frontend

```bash
cd ca-desk/frontend
npm install
npm run dev                      # → http://localhost:5173
```

**Demo login:** `demo@cadesk.in` / `demo1234`

---

## 🔑 Environment Variables (`backend/.env`)

```env
# SQLite for local dev; switch to Postgres for production
DATABASE_URL=sqlite+aiosqlite:///./cadesk.db

# Auth — use a random 64-char string
JWT_SECRET=change-me-in-production
JWT_ALGORITHM=HS256
JWT_EXPIRE_MINUTES=1440

# Anthropic
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_SMALL_MODEL=claude-haiku-4-5-20251001    # cheap classification
ANTHROPIC_REASONING_MODEL=claude-sonnet-4-6         # agents + copilot

# CORS
BACKEND_CORS_ORIGINS=http://localhost:5173
ENVIRONMENT=development
```

**To rotate the Anthropic key:** update `ANTHROPIC_API_KEY` in `.env` and restart the backend.

---

## 📦 Project Structure

```
ca-desk/
├── backend/
│   ├── app/
│   │   ├── main.py                     # FastAPI app + lifespan
│   │   ├── core/
│   │   │   ├── config.py               # Pydantic settings
│   │   │   ├── database.py             # Async SQLAlchemy engine
│   │   │   ├── security.py             # bcrypt + JWT
│   │   │   └── deps.py                 # Auth + firm_id scoping
│   │   ├── models/                     # SQLModel tables
│   │   ├── schemas/                    # Pydantic request/response
│   │   ├── api/
│   │   │   ├── auth.py                 # Register + login
│   │   │   ├── clients.py              # Client CRUD
│   │   │   ├── compliance.py           # Event CRUD + mark filed
│   │   │   ├── compliance_gen.py       # Generate deadlines from profile
│   │   │   ├── tasks.py                # Task CRUD + Kanban
│   │   │   ├── documents.py            # Upload + metadata
│   │   │   ├── invoices.py             # Invoice CRUD
│   │   │   ├── notes.py                # Client notes
│   │   │   ├── timeline.py             # Per-client history feed
│   │   │   ├── dashboard.py            # Aggregated stats
│   │   │   ├── settings.py             # Firm / staff / data management
│   │   │   └── ai.py                   # All AI endpoints
│   │   ├── services/
│   │   │   └── deadline_engine.py      # Indian compliance calendar rules
│   │   ├── ai/
│   │   │   ├── claude_client.py        # Anthropic SDK wrapper
│   │   │   ├── daily_brief.py          # Daily Brief Agent
│   │   │   ├── document_extraction.py  # Classify + extract + auto-task
│   │   │   ├── copilot.py              # DB Copilot (tool-calling)
│   │   │   ├── backlog_planner.py      # Penalty-ranked catch-up plan
│   │   │   └── reminder_drafter.py     # Client reminder email/WhatsApp
│   │   ├── jobs/scheduler.py           # APScheduler nightly refresh
│   │   └── seed/demo_data.py           # Demo firm seeder
│   └── requirements.txt
├── frontend/src/
│   ├── api/client.ts                   # Typed fetch wrapper
│   ├── lib/auth.ts                     # Zustand auth store
│   ├── lib/query.ts                    # TanStack QueryClient
│   ├── types/index.ts                  # Shared TS types
│   ├── components/Layout.tsx           # Sidebar + AI drawer
│   └── features/
│       ├── auth/LoginPage.tsx
│       ├── dashboard/DashboardPage.tsx
│       ├── clients/                    # List + detail pages
│       ├── compliance/CompliancePage.tsx
│       ├── tasks/TasksPage.tsx         # Kanban + Backlog
│       ├── documents/DocumentsPage.tsx
│       ├── billing/BillingPage.tsx
│       ├── settings/SettingsPage.tsx   # Data management + audit log
│       └── assistant/AssistantPanel.tsx
├── .claude/launch.json                 # Dev server launch configs
├── .env.example
└── README.md
```

---

## 🤖 AI Agents

All agents in `backend/app/ai/` — plain async Python, Anthropic tool-use, no heavy framework.

| Agent | Endpoint | Model | What it does |
|---|---|---|---|
| **Daily Brief** | `GET /api/ai/daily-brief` | Haiku | Today's priority summary with risks and suggestions |
| **Document Extraction** | `POST /api/ai/extract-document/{id}` | Haiku → Sonnet | Classifies doc, extracts fields, auto-creates tasks for notices |
| **DB Copilot** | `POST /api/ai/chat` | Sonnet | Tool-calling agent grounded in live DB — answers questions about clients, deadlines, backlog |
| **Backlog Planner** | `GET /api/ai/backlog-plan` | Sonnet | Orders overdue work by penalty-risk (₹/day), estimates effort |
| **Reminder Drafter** | `POST /api/ai/draft-reminder` | Sonnet | Email + WhatsApp draft for a client — CA reviews before sending |

**Safety guarantees:**
- Copilot is **read-only** — write actions return proposals the CA must confirm in UI
- Every API call logs to `AIInteraction` (tokens, model, prompt) for cost tracking
- Haiku for cheap tasks; Sonnet only where reasoning matters
- All AI output carries "advisory — verify before filing" disclaimers

---

## 📅 Compliance Deadline Engine

`backend/app/services/deadline_engine.py` generates all recurring statutory deadlines from each client's compliance profile:

| Return | Due Date | Applies To |
|---|---|---|
| GSTR-1 | 11th of following month | GST regular/QRMP |
| GSTR-3B | 20th of following month | All GST registrants |
| TDS Payment | 7th (30 Apr for March) | TDS deductors |
| TDS Return 24Q/26Q | 31 Jul / 31 Oct / 31 Jan / 31 May | TDS deductors |
| Advance Tax | 15 Jun / 15 Sep / 15 Dec / 15 Mar | ITR filers |
| ITR (non-audit) | 31 Jul | Individuals/non-audit |
| ITR (audit) | 31 Oct | Audit cases |
| Tax Audit 3CA/3CB-3CD | 30 Sep | Audit cases |
| ROC AOC-4 | 29 Oct | Pvt Ltd |
| ROC MGT-7 | 28 Nov | Pvt Ltd |
| LLP Form 11 | 30 May | LLP |
| LLP Form 8 | 30 Oct | LLP |
| GSTR-9 Annual | 31 Dec | GST registrants |

> ⚠️ **Due dates are indicative.** Always verify against official GST / MCA / Income-Tax portals. The government frequently revises and extends dates. All dates can be edited by the CA from the Compliance Calendar.

---

## 🔒 Security

- Every query is **scoped to `firm_id`** from the JWT — cross-firm data access is impossible at the query layer
- **Two roles:** `owner` (full access + destructive ops) and `staff` (no hard-deletes)
- **Passwords:** bcrypt-hashed, never stored plaintext
- **Destructive actions:** two-step (type client name + modal confirm), cascading transaction, writes `AuditLog`
- **What we never store:** bank credentials, portal passwords, card numbers

---

## 🚢 Production Deployment

### Backend → Render / Railway

```
Build: pip install -r requirements.txt
Start: uvicorn app.main:app --host 0.0.0.0 --port $PORT
Root:  ca-desk/backend
Env:   DATABASE_URL, ANTHROPIC_API_KEY, JWT_SECRET, BACKEND_CORS_ORIGINS
```

### Frontend → Vercel

```
Root:         ca-desk/frontend
Build:        npm run build
Env:          VITE_API_URL=https://your-backend.onrender.com/api
```

### Database → Supabase

1. Create a free project at [supabase.com](https://supabase.com)
2. Set `DATABASE_URL=postgresql+asyncpg://postgres:PWD@db.PROJECT.supabase.co:5432/postgres`
3. Tables are auto-created on first startup
4. Enable Row-Level Security in the Supabase dashboard for defense-in-depth

---

## 🧪 Demo Credentials

| Role | Email | Password |
|---|---|---|
| Owner (CA Rajesh Sharma) | `demo@cadesk.in` | `demo1234` |
| Staff (Priya Mehta) | `priya@cadesk.in` | `staff1234` |

Demo firm "Sharma & Associates" includes 8 clients (Individual, Pvt Ltd, LLP, Partnership, Trust, Proprietorship) with compliance events, tasks, invoices, notes, and timeline history.

---

## ⚠️ Known MVP Limitations & Roadmap

| Limitation | Path to Fix |
|---|---|
| SQLite in local dev | Set `DATABASE_URL` to Postgres for production |
| File download requires Supabase config | Set `SUPABASE_*` env vars; files currently upload to `backend/storage/` locally |
| APScheduler runs in-process | Move to Celery + Redis at scale |
| AI calls are un-cached | Add Redis caching for Daily Brief and Backlog Plan |
| WeasyPrint PDF export needs system libs | `brew install pango` on macOS; works out-of-box on Linux |

**Out of scope for MVP (planned):**
- Direct e-filing / DSC integration
- Client-facing portal / login
- WhatsApp / email auto-send
- Native mobile app (React Native / Flutter — backend API is already mobile-ready)
- Payment gateway
- India data residency (self-hosted Postgres for DPDP Act)
- Multi-language (Hindi, Marathi, Tamil)
