import json
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.ai.claude_client import call_claude
from app.core.config import settings
from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.task import Task


async def draft_client_reminder(client_id: UUID, context: str, session: AsyncSession, firm_id: UUID) -> tuple[str, int]:
    client = await session.get(Client, client_id)
    if not client or client.firm_id != firm_id:
        return "Client not found", 0

    pending_events = await session.execute(
        select(ComplianceEvent).where(ComplianceEvent.client_id == client_id, ComplianceEvent.status.not_in(["filed", "na"]))
    )
    pending_tasks = await session.execute(
        select(Task).where(Task.client_id == client_id, Task.status == "waiting_client")
    )

    info = {
        "client_name": client.name,
        "client_type": client.client_type,
        "pending_filings": [{"title": e.title, "due_date": str(e.due_date)} for e in pending_events.scalars().all()],
        "waiting_on_client": [{"title": t.title, "due_date": str(t.due_date) if t.due_date else None} for t in pending_tasks.scalars().all()],
        "additional_context": context,
    }

    prompt = f"""Draft a polite, professional reminder message for a Chartered Accountant to send to their client.
The message should be firm but courteous, mention specific deadlines, and request action.

CLIENT CONTEXT:
{json.dumps(info, indent=2)}

Draft both:
1. An email version (with subject line)
2. A short WhatsApp version (under 300 characters)

Format:
EMAIL SUBJECT: ...
EMAIL BODY: ...

WHATSAPP: ..."""

    text, tokens = await call_claude(prompt, model=settings.ANTHROPIC_REASONING_MODEL, max_tokens=1000)
    return text, tokens
