import json
import logging
from datetime import date, timedelta
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.ai.claude_client import call_claude
from app.core.config import settings

logger = logging.getLogger(__name__)
from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.task import Task


async def generate_daily_brief(firm_id: UUID, session: AsyncSession) -> tuple[dict, int]:
    today = date.today()
    tomorrow = today + timedelta(days=1)
    three_days = today + timedelta(days=3)

    due_today_q = (
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(ComplianceEvent.firm_id == firm_id, ComplianceEvent.due_date == today, ComplianceEvent.status != "filed")
    )
    due_today = (await session.execute(due_today_q)).all()

    due_tomorrow_q = (
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(ComplianceEvent.firm_id == firm_id, ComplianceEvent.due_date == tomorrow, ComplianceEvent.status != "filed")
    )
    due_tomorrow = (await session.execute(due_tomorrow_q)).all()

    overdue_q = (
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(ComplianceEvent.firm_id == firm_id, ComplianceEvent.due_date < today, ComplianceEvent.status.not_in(["filed", "na"]))
    )
    overdue = (await session.execute(overdue_q)).all()

    overdue_tasks_q = select(func.count()).select_from(Task).where(
        Task.firm_id == firm_id, Task.due_date < today, Task.status != "done"
    )
    overdue_tasks = (await session.execute(overdue_tasks_q)).scalar() or 0

    unreviewed_docs_q = select(func.count()).select_from(Document).where(
        Document.firm_id == firm_id, Document.ai_summary == None
    )
    unreviewed_docs = (await session.execute(unreviewed_docs_q)).scalar() or 0

    context = {
        "date": str(today),
        "due_today": [{"event": e.title, "client": cn, "kind": e.kind} for e, cn in due_today],
        "due_tomorrow": [{"event": e.title, "client": cn, "kind": e.kind} for e, cn in due_tomorrow],
        "overdue_filings": [{"event": e.title, "client": cn, "due_date": str(e.due_date), "days_overdue": (today - e.due_date).days} for e, cn in overdue],
        "overdue_tasks_count": overdue_tasks,
        "unreviewed_documents": unreviewed_docs,
    }

    prompt = f"""You are a practice management assistant for a Chartered Accountant firm in India.
Based on this data, generate a concise daily brief. Be specific with names and numbers.

DATA:
{json.dumps(context, indent=2)}

Respond in JSON with this structure:
{{
  "headline": "One-line summary of today's priority",
  "focus_items": ["List of 3-5 specific things to focus on today"],
  "risks": ["Any items that pose penalty/compliance risk"],
  "suggestions": ["1-2 actionable suggestions"]
}}

Only output valid JSON, no markdown."""

    fallback = {
        "headline": f"{len(overdue)} overdue compliance deadlines and {overdue_tasks} overdue tasks need attention today.",
        "focus_items": [
            *(f"{cn}: {e.title} was due on {e.due_date}" for e, cn in overdue[:3]),
            *(f"{cn}: {e.title} is due today" for e, cn in due_today[:2]),
        ][:5],
        "risks": [
            f"{cn}: {e.title} is {(today - e.due_date).days} days overdue"
            for e, cn in overdue[:3]
        ],
        "suggestions": [
            "Clear overdue GST/TDS items before lower-risk advisory work.",
            f"Review {unreviewed_docs} pending documents before assigning filing tasks.",
        ],
    }

    try:
        text, tokens = await call_claude(prompt, model=settings.ANTHROPIC_SMALL_MODEL)
    except Exception as exc:
        logger.error("Daily brief AI call failed: %s: %s", type(exc).__name__, exc)
        return fallback, 0

    try:
        brief = json.loads(text)
    except json.JSONDecodeError:
        brief = fallback

    return brief, tokens
