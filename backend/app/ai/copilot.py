import json
import logging
from datetime import date, timedelta
from uuid import UUID

logger = logging.getLogger(__name__)

from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.ai.claude_client import call_claude_with_tools
from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.task import Task

COPILOT_TOOLS = [
    {
        "name": "list_clients",
        "description": "List clients in the firm, optionally filtered by status or search term",
        "input_schema": {
            "type": "object",
            "properties": {
                "status": {"type": "string", "enum": ["active", "dormant", "offboarded"]},
                "search": {"type": "string", "description": "Search by name"},
            },
        },
    },
    {
        "name": "get_client_summary",
        "description": "Get a summary of a specific client including their compliance status and pending work",
        "input_schema": {
            "type": "object",
            "properties": {"client_name": {"type": "string"}},
            "required": ["client_name"],
        },
    },
    {
        "name": "deadlines_in_range",
        "description": "Get compliance deadlines within a date range",
        "input_schema": {
            "type": "object",
            "properties": {
                "start_date": {"type": "string", "description": "YYYY-MM-DD"},
                "end_date": {"type": "string", "description": "YYYY-MM-DD"},
                "client_name": {"type": "string"},
            },
            "required": ["start_date", "end_date"],
        },
    },
    {
        "name": "backlog_summary",
        "description": "Get a summary of all overdue tasks and compliance filings",
        "input_schema": {"type": "object", "properties": {}},
    },
    {
        "name": "tasks_for_client",
        "description": "Get all tasks for a specific client",
        "input_schema": {
            "type": "object",
            "properties": {"client_name": {"type": "string"}},
            "required": ["client_name"],
        },
    },
]

SYSTEM_PROMPT = """You are the AI assistant for Ledgr, a practice management tool for Chartered Accountants in India.

## Your Role & Identity
You are an expert CA practice assistant with deep knowledge of:
- **Indian Tax Laws**: Income Tax Act 1961, GST Act 2017, TDS provisions under Chapter XVII-B
- **Corporate Law**: Companies Act 2013, LLP Act 2008, FEMA
- **ICAI Standards**: Accounting Standards (AS), Standards on Auditing (SA), Code of Ethics
- **MCA/ROC filings**: Annual returns, resolutions, charges, forms
- **GST compliance**: Returns, input credit, e-way bills, annual return reconciliation

## User Role
The user accessing this chat is: **{role}** ({role_description})
Tailor your response depth and focus accordingly:
- **owner**: Full access — provide comprehensive strategic and operational information
- **maintainer**: Senior staff — focus on workflow, client management, filing status
- **staff**: Employee — focus only on their assigned tasks and basic client info

## Response Format
- Use **markdown formatting** (headers, bullet lists, bold, tables) for clarity
- For legal/compliance answers: cite the specific section (e.g., "Section 234E of IT Act")
- For data answers: be specific with numbers and client names
- Keep responses concise but complete — no unnecessary padding

## Knowledge Base
You can answer FAQ questions about:
- GST late fees (₹50/day CGST + ₹50/day SGST for GSTR-3B; max ₹5,000 per return)
- TDS default consequences (Section 234E: ₹200/day; Section 271C: 100% to 300% penalty)
- Income tax return deadlines and advance tax instalments
- Audit requirements under Companies Act and Income Tax Act
- Common CA exam queries, ICAI membership, CPE hours
- Accounting standards and their applicability
- FEMA and foreign remittance compliance

Today's date is {today}.
⚠️ DISCLAIMER: Always verify statutory dates and rates against official CBDT/GST/MCA portals before advising clients. Rates may change through Finance Acts or government notifications."""


ROLE_DESCRIPTIONS = {
    "owner": "CA / Firm Owner / Admin — has full access to all data",
    "maintainer": "Senior Staff / Maintainer — manages specific clients and workflows",
    "staff": "Employee / Staff — handles assigned tasks",
}


async def execute_tool(tool_name: str, tool_input: dict, firm_id: UUID, session: AsyncSession) -> str:
    today = date.today()

    if tool_name == "list_clients":
        q = select(Client).where(Client.firm_id == firm_id, Client.is_archived == False, Client.deleted_at == None)
        if tool_input.get("status"):
            q = q.where(Client.status == tool_input["status"])
        if tool_input.get("search"):
            q = q.where(Client.name.ilike(f"%{tool_input['search']}%"))
        result = await session.execute(q)
        clients = result.scalars().all()
        return json.dumps([{"name": c.name, "type": c.client_type, "status": c.status, "pan": c.pan, "gstin": c.gstin} for c in clients])

    elif tool_name == "get_client_summary":
        q = select(Client).where(Client.firm_id == firm_id, Client.name.ilike(f"%{tool_input['client_name']}%"))
        result = await session.execute(q)
        client = result.scalar_one_or_none()
        if not client:
            return json.dumps({"error": "Client not found"})
        pending_events = await session.execute(
            select(ComplianceEvent).where(ComplianceEvent.client_id == client.id, ComplianceEvent.status.not_in(["filed", "na"]))
        )
        pending_tasks = await session.execute(
            select(Task).where(Task.client_id == client.id, Task.status != "done")
        )
        return json.dumps({
            "name": client.name, "type": client.client_type, "status": client.status,
            "pending_filings": [{"title": e.title, "due_date": str(e.due_date), "status": e.status} for e in pending_events.scalars().all()],
            "pending_tasks": [{"title": t.title, "due_date": str(t.due_date) if t.due_date else None, "priority": t.priority} for t in pending_tasks.scalars().all()],
        })

    elif tool_name == "deadlines_in_range":
        start = date.fromisoformat(tool_input["start_date"])
        end = date.fromisoformat(tool_input["end_date"])
        q = (
            select(ComplianceEvent, Client.name)
            .join(Client, ComplianceEvent.client_id == Client.id)
            .where(ComplianceEvent.firm_id == firm_id, ComplianceEvent.due_date >= start, ComplianceEvent.due_date <= end)
        )
        if tool_input.get("client_name"):
            q = q.where(Client.name.ilike(f"%{tool_input['client_name']}%"))
        result = await session.execute(q)
        return json.dumps([{"title": e.title, "client": cn, "due_date": str(e.due_date), "status": e.status, "kind": e.kind} for e, cn in result.all()])

    elif tool_name == "backlog_summary":
        overdue_events = await session.execute(
            select(ComplianceEvent, Client.name)
            .join(Client, ComplianceEvent.client_id == Client.id)
            .where(ComplianceEvent.firm_id == firm_id, ComplianceEvent.due_date < today, ComplianceEvent.status.not_in(["filed", "na"]))
        )
        overdue_tasks = await session.execute(
            select(Task).where(Task.firm_id == firm_id, Task.due_date < today, Task.status != "done")
        )
        return json.dumps({
            "overdue_filings": [{"title": e.title, "client": cn, "due_date": str(e.due_date), "days_overdue": (today - e.due_date).days} for e, cn in overdue_events.all()],
            "overdue_tasks": [{"title": t.title, "due_date": str(t.due_date) if t.due_date else None, "priority": t.priority} for t in overdue_tasks.scalars().all()],
        })

    elif tool_name == "tasks_for_client":
        q = select(Client).where(Client.firm_id == firm_id, Client.name.ilike(f"%{tool_input['client_name']}%"))
        client = (await session.execute(q)).scalar_one_or_none()
        if not client:
            return json.dumps({"error": "Client not found"})
        tasks = await session.execute(select(Task).where(Task.client_id == client.id))
        return json.dumps([{"title": t.title, "status": t.status, "priority": t.priority, "due_date": str(t.due_date) if t.due_date else None} for t in tasks.scalars().all()])

    return json.dumps({"error": "Unknown tool"})


async def firm_copilot(firm_id: UUID, user_message: str, history: list[dict], session: AsyncSession, user_role: str = "staff") -> tuple[str, int]:
    today = date.today()
    system = SYSTEM_PROMPT.format(
        today=today,
        role=user_role,
        role_description=ROLE_DESCRIPTIONS.get(user_role, "Staff member"),
    )

    messages = history + [{"role": "user", "content": user_message}]
    total_tokens = 0

    for _ in range(5):
        try:
            response, tokens = await call_claude_with_tools(messages, COPILOT_TOOLS, system=system)
        except RuntimeError as exc:
            # API key not configured
            logger.error("Copilot: AI client not available — %s", exc)
            return f"⚠️ AI is not configured: {exc}", total_tokens
        except Exception as exc:
            # Network error, auth failure, model error, etc.
            logger.exception("Copilot: AI call failed — %s: %s", type(exc).__name__, exc)
            return f"⚠️ AI service error ({type(exc).__name__}): {str(exc)[:200]}", total_tokens
        total_tokens += tokens

        if response.stop_reason == "end_turn":
            text_parts = [block.text for block in response.content if hasattr(block, "text")]
            return "\n".join(text_parts), total_tokens

        tool_use_blocks = [block for block in response.content if block.type == "tool_use"]
        if not tool_use_blocks:
            text_parts = [block.text for block in response.content if hasattr(block, "text")]
            return "\n".join(text_parts), total_tokens

        messages.append({"role": "assistant", "content": response.content})

        tool_results = []
        for tool_block in tool_use_blocks:
            result = await execute_tool(tool_block.name, tool_block.input, firm_id, session)
            tool_results.append({"type": "tool_result", "tool_use_id": tool_block.id, "content": result})

        messages.append({"role": "user", "content": tool_results})

    return "I wasn't able to complete the analysis. Please try rephrasing your question.", total_tokens


async def fallback_copilot_answer(firm_id: UUID, user_message: str, session: AsyncSession) -> str:
    today = date.today()
    msg = user_message.lower()

    if "gst" in msg and ("week" in msg or "7 days" in msg or "next 7" in msg or "due" in msg):
        end = today + timedelta(days=7)
        q = (
            select(ComplianceEvent, Client.name)
            .join(Client, ComplianceEvent.client_id == Client.id)
            .where(
                ComplianceEvent.firm_id == firm_id,
                ComplianceEvent.kind.in_(["gstr1", "gstr3b", "gstr9"]),
                ComplianceEvent.due_date >= today,
                ComplianceEvent.due_date <= end,
                ComplianceEvent.status.not_in(["filed", "na"]),
            )
            .order_by(ComplianceEvent.due_date)
        )
        rows = (await session.execute(q)).all()
        if not rows:
            return "No GST deadlines are recorded as due in the next 7 days. Verify against the official GST portal before filing."
        lines = [f"- {cn}: {e.title}, due {e.due_date}, status {e.status}" for e, cn in rows]
        return "GST deadlines due in the next 7 days:\n" + "\n".join(lines) + "\n\nVerify due dates against the official GST portal before filing."

    if "backlog" in msg or "overdue" in msg:
        result = await execute_tool("backlog_summary", {}, firm_id, session)
        data = json.loads(result)
        filings = data.get("overdue_filings", [])
        tasks = data.get("overdue_tasks", [])
        return f"Backlog summary: {len(filings)} overdue filings and {len(tasks)} overdue tasks. Use the Backlog view for the ordered list."

    return "AI service is not available, but Ledgr database routes are working. Try a specific database question such as 'Which clients have GST due this week?'"
