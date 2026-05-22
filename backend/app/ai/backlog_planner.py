import json
from datetime import date
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.ai.claude_client import call_claude
from app.core.config import settings
from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.task import Task


async def plan_backlog(firm_id: UUID, session: AsyncSession) -> tuple[dict, int]:
    today = date.today()

    overdue_events_q = (
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(ComplianceEvent.firm_id == firm_id, ComplianceEvent.due_date < today, ComplianceEvent.status.not_in(["filed", "na"]))
        .order_by(ComplianceEvent.due_date)
    )
    overdue_events = (await session.execute(overdue_events_q)).all()

    overdue_tasks_q = (
        select(Task)
        .where(Task.firm_id == firm_id, Task.due_date < today, Task.status != "done")
        .order_by(Task.due_date)
    )
    overdue_tasks = (await session.execute(overdue_tasks_q)).scalars().all()

    items = []
    for event, client_name in overdue_events:
        items.append({
            "type": "compliance_filing",
            "title": event.title,
            "client": client_name,
            "due_date": str(event.due_date),
            "days_overdue": (today - event.due_date).days,
            "kind": event.kind,
        })
    for task in overdue_tasks:
        items.append({
            "type": "task",
            "title": task.title,
            "due_date": str(task.due_date) if task.due_date else None,
            "days_overdue": (today - task.due_date).days if task.due_date else 0,
            "priority": task.priority,
        })

    if not items:
        return {"plan": [], "summary": "No overdue items — you're all caught up!"}, 0

    prompt = f"""You are a practice management advisor for a Chartered Accountant firm in India.

Analyze this backlog and create a prioritized catch-up plan. Consider:
- GST/TDS late filings incur per-day penalties (GST: ₹50/day CGST+SGST, TDS: ₹200/day u/s 234E)
- Higher penalty exposure = higher priority
- Group related items for the same client when possible

OVERDUE ITEMS:
{json.dumps(items, indent=2)}

Respond in JSON:
{{
  "summary": "1-2 sentence overview",
  "plan": [
    {{"rank": 1, "title": "...", "client": "...", "reason": "why this is priority", "estimated_effort": "30 min / 1 hour / half day"}},
    ...
  ],
  "total_penalty_risk": "estimated daily penalty exposure in ₹"
}}

Only output valid JSON."""

    text, tokens = await call_claude(prompt, model=settings.ANTHROPIC_REASONING_MODEL, max_tokens=2000)
    try:
        plan = json.loads(text)
    except json.JSONDecodeError:
        plan = {"summary": "Could not generate plan", "plan": items, "total_penalty_risk": "Unknown"}

    return plan, tokens
