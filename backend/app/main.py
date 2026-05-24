from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import init_db, get_session


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Database initialization - comment out for now if DB is not available
    try:
        await init_db()
    except Exception as e:
        print(f"Warning: Could not initialize database: {e}")

    from app.jobs.scheduler import start_scheduler
    try:
        start_scheduler()
    except Exception as e:
        print(f"Warning: Could not start scheduler: {e}")

    yield

    from app.jobs.scheduler import stop_scheduler
    try:
        stop_scheduler()
    except Exception as e:
        print(f"Warning: Could not stop scheduler: {e}")


app = FastAPI(title="Ledgr API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS.split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.api import auth, clients, compliance, compliance_gen, tasks, documents, invoices, notes, timeline, dashboard, settings as settings_api, ai, admin, salary, messages
from app.api.ai_documents import router as ai_docs_router
from app.api.gst_filing import router as gst_filing_router
from app.api.recurring_billing import router as recurring_billing_router
from app.api import communication_log, reminder_templates, cycle_documents
from app.api import document_checklist

app.include_router(auth.router, prefix="/api")
app.include_router(clients.router, prefix="/api")
app.include_router(compliance.router, prefix="/api")
app.include_router(compliance_gen.router, prefix="/api")
app.include_router(tasks.router, prefix="/api")
app.include_router(documents.router, prefix="/api")
app.include_router(invoices.router, prefix="/api")
app.include_router(notes.router, prefix="/api")
app.include_router(timeline.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(settings_api.router, prefix="/api")
app.include_router(ai.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(salary.router, prefix="/api")
app.include_router(messages.router, prefix="/api")
app.include_router(ai_docs_router, prefix="/api")
app.include_router(gst_filing_router, prefix="/api")
app.include_router(recurring_billing_router, prefix="/api")
app.include_router(communication_log.router, prefix="/api")
app.include_router(reminder_templates.router, prefix="/api")
app.include_router(cycle_documents.router, prefix="/api")
app.include_router(document_checklist.router, prefix="/api")


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "ca-desk"}


@app.post("/api/seed")
async def seed():
    from app.core.database import async_session
    from app.seed.demo_data import seed_demo_data
    async with async_session() as session:
        result = await seed_demo_data(session)
    return result
