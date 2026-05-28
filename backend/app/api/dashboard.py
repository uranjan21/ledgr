from datetime import date, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.gst_filing import GSTFilingCycle
from app.models.invoice import Invoice
from app.models.task import Task
from app.models.user import User
from app.schemas.compliance import ComplianceEventRead
from app.schemas.dashboard import DashboardResponse, DashboardStats
from app.schemas.task import TaskRead

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardResponse)
async def get_dashboard(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    today = date.today()
    week_start = today - timedelta(days=today.weekday())

    active_clients_q = select(func.count()).select_from(Client).where(
        Client.firm_id == firm_id, Client.status == "active", Client.is_archived == False
    )
    active_clients = (await session.execute(active_clients_q)).scalar() or 0

    tasks_done_q = select(func.count()).select_from(Task).where(
        Task.firm_id == firm_id, Task.status == "done", Task.updated_at >= week_start
    )
    tasks_done = (await session.execute(tasks_done_q)).scalar() or 0

    month_start = today.replace(day=1)
    revenue_q = select(func.coalesce(func.sum(Invoice.total), 0)).where(
        Invoice.firm_id == firm_id, Invoice.status == "paid", Invoice.paid_on >= month_start
    )
    revenue = (await session.execute(revenue_q)).scalar() or 0

    docs_pending_q = select(func.count()).select_from(Document).where(
        Document.firm_id == firm_id, Document.ai_summary == None
    )
    docs_pending = (await session.execute(docs_pending_q)).scalar() or 0

    # Filing completion this month
    current_period_monthly = today.strftime("%Y-%m")
    filings_done_q = select(func.count()).select_from(GSTFilingCycle).where(
        GSTFilingCycle.firm_id == firm_id,
        GSTFilingCycle.status == "filed",
        GSTFilingCycle.filed_at >= month_start,
    )
    filings_done = (await session.execute(filings_done_q)).scalar() or 0

    filings_total_q = select(func.count()).select_from(GSTFilingCycle).where(
        GSTFilingCycle.firm_id == firm_id,
        GSTFilingCycle.period == current_period_monthly,
    )
    filings_total = (await session.execute(filings_total_q)).scalar() or 0

    # Unpaid / outstanding invoices (draft + sent, not paid)
    unpaid_amount_q = select(func.coalesce(func.sum(Invoice.total), 0)).where(
        Invoice.firm_id == firm_id,
        Invoice.status.in_(["draft", "sent"]),
    )
    unpaid_amount = float((await session.execute(unpaid_amount_q)).scalar() or 0)

    unpaid_count_q = select(func.count()).select_from(Invoice).where(
        Invoice.firm_id == firm_id,
        Invoice.status.in_(["draft", "sent"]),
    )
    unpaid_count = (await session.execute(unpaid_count_q)).scalar() or 0

    deadlines_today_q = (
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(ComplianceEvent.firm_id == firm_id, ComplianceEvent.due_date == today, ComplianceEvent.status != "filed")
    )
    deadlines_today_rows = (await session.execute(deadlines_today_q)).all()
    deadlines_today = [ComplianceEventRead(**e.model_dump(), client_name=cn) for e, cn in deadlines_today_rows]

    overdue_q = (
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(ComplianceEvent.firm_id == firm_id, ComplianceEvent.due_date < today, ComplianceEvent.status.not_in(["filed", "na"]))
        .order_by(ComplianceEvent.due_date)
    )
    overdue_rows = (await session.execute(overdue_q)).all()
    overdue_deadlines = [ComplianceEventRead(**e.model_dump(), client_name=cn) for e, cn in overdue_rows]

    three_days = today + timedelta(days=3)
    at_risk_q = (
        select(ComplianceEvent.client_id, Client.name, func.count().label("cnt"))
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(
            ComplianceEvent.firm_id == firm_id,
            ComplianceEvent.due_date <= three_days,
            ComplianceEvent.due_date >= today,
            ComplianceEvent.status.not_in(["filed", "na"]),
        )
        .group_by(ComplianceEvent.client_id, Client.name)
    )
    at_risk_rows = (await session.execute(at_risk_q)).all()
    at_risk_clients = [{"client_id": str(cid), "client_name": cn, "pending_count": cnt} for cid, cn, cnt in at_risk_rows]

    overdue_tasks_q = select(func.count()).select_from(Task).where(
        Task.firm_id == firm_id, Task.due_date < today, Task.status != "done"
    )
    overdue_tasks_count = (await session.execute(overdue_tasks_q)).scalar() or 0

    oldest_task_q = (
        select(Task)
        .where(Task.firm_id == firm_id, Task.status != "done", Task.due_date != None)
        .order_by(Task.due_date.asc())
        .limit(1)
    )
    oldest_result = (await session.execute(oldest_task_q)).scalar_one_or_none()
    oldest_pending_task = None
    if oldest_result:
        client_name = None
        if oldest_result.client_id:
            c = await session.get(Client, oldest_result.client_id)
            client_name = c.name if c else None
        oldest_pending_task = TaskRead(**oldest_result.model_dump(), client_name=client_name)

    return DashboardResponse(
        stats=DashboardStats(
            active_clients=active_clients,
            tasks_done_this_week=tasks_done,
            revenue_billed_this_month=float(revenue),
            documents_pending_review=docs_pending,
            filings_done_this_month=filings_done,
            filings_total_this_month=filings_total,
            unpaid_invoices_amount=unpaid_amount,
            unpaid_invoices_count=unpaid_count,
        ),
        deadlines_today=deadlines_today,
        overdue_deadlines=overdue_deadlines,
        at_risk_clients=at_risk_clients,
        overdue_tasks_count=overdue_tasks_count,
        oldest_pending_task=oldest_pending_task,
    )
