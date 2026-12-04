from datetime import date, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import assigned_to_user, get_current_user, get_firm_id, is_staff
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

    # Staff are documented as seeing "only their assigned tasks", so every task
    # figure below is scoped to them. Owners and maintainers see the firm.
    staff_only = is_staff(user)
    mine = assigned_to_user(Task, user)

    tasks_done_q = select(func.count()).select_from(Task).where(
        Task.firm_id == firm_id, Task.status == "done", Task.updated_at >= week_start
    )
    if staff_only:
        tasks_done_q = tasks_done_q.where(mine)
    tasks_done = (await session.execute(tasks_done_q)).scalar() or 0

    month_start = today.replace(day=1)
    revenue_q = select(func.coalesce(func.sum(Invoice.total), 0)).where(
        Invoice.firm_id == firm_id, Invoice.status == "paid", Invoice.paid_on >= month_start
    )
    revenue = (await session.execute(revenue_q)).scalar() or 0

    # "Pending review" must match the review queue the CA actually works from
    # (review_status == "pending"), not "not yet AI-analyzed".
    docs_pending_q = select(func.count()).select_from(Document).where(
        Document.firm_id == firm_id, Document.review_status == "pending"
    )
    docs_pending = (await session.execute(docs_pending_q)).scalar() or 0

    # Filing completion this month — both counts are scoped to the SAME cycle set
    # (this month's period) so "done" is always a subset of "total" and the ratio
    # can never exceed 100%.
    current_period_monthly = today.strftime("%Y-%m")
    filings_total_q = select(func.count()).select_from(GSTFilingCycle).where(
        GSTFilingCycle.firm_id == firm_id,
        GSTFilingCycle.period == current_period_monthly,
    )
    filings_total = (await session.execute(filings_total_q)).scalar() or 0

    filings_done_q = select(func.count()).select_from(GSTFilingCycle).where(
        GSTFilingCycle.firm_id == firm_id,
        GSTFilingCycle.period == current_period_monthly,
        GSTFilingCycle.status == "filed",
    )
    filings_done = (await session.execute(filings_done_q)).scalar() or 0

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

    # All-time: total billed and total collected
    total_billed_q = select(func.coalesce(func.sum(Invoice.total), 0)).where(
        Invoice.firm_id == firm_id,
    )
    total_billed = float((await session.execute(total_billed_q)).scalar() or 0)

    total_collected_q = select(func.coalesce(func.sum(Invoice.total), 0)).where(
        Invoice.firm_id == firm_id,
        Invoice.status == "paid",
    )
    total_collected = float((await session.execute(total_collected_q)).scalar() or 0)

    # Filings by type (from ComplianceEvent, classified by kind/title)
    events_q = select(ComplianceEvent.kind, ComplianceEvent.title, ComplianceEvent.status).where(
        ComplianceEvent.firm_id == firm_id
    )
    events_rows = (await session.execute(events_q)).all()

    def _classify(kind: str, title: str) -> str:
        k, t = kind.lower(), title.lower()
        if "gst" in k or "gst" in t: return "GST"
        if "tds" in k or "tds" in t: return "TDS"
        if "itr" in k or "itr" in t or "income tax" in t: return "ITR"
        if "roc" in k or "roc" in t or "mca" in t: return "ROC / MCA"
        if "audit" in k or "audit" in t: return "Audit"
        if "pf" in k or "esi" in k or "pf" in t or "esi" in t: return "PF / ESI"
        return "Other"

    filings_by_type: dict = {}
    for kind, title, status in events_rows:
        ftype = _classify(kind or "", title or "")
        if ftype not in filings_by_type:
            filings_by_type[ftype] = {"total": 0, "filed": 0, "pending": 0}
        filings_by_type[ftype]["total"] += 1
        if status == "filed":
            filings_by_type[ftype]["filed"] += 1
        else:
            filings_by_type[ftype]["pending"] += 1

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

    week_end = today + timedelta(days=7)
    upcoming_q = (
        select(ComplianceEvent, Client.name)
        .join(Client, ComplianceEvent.client_id == Client.id)
        .where(
            ComplianceEvent.firm_id == firm_id,
            ComplianceEvent.due_date > today,
            ComplianceEvent.due_date <= week_end,
            ComplianceEvent.status.not_in(["filed", "na"]),
        )
        .order_by(ComplianceEvent.due_date)
    )
    upcoming_rows = (await session.execute(upcoming_q)).all()
    upcoming_deadlines = [ComplianceEventRead(**e.model_dump(), client_name=cn) for e, cn in upcoming_rows]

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
    if staff_only:
        overdue_tasks_q = overdue_tasks_q.where(mine)
    overdue_tasks_count = (await session.execute(overdue_tasks_q)).scalar() or 0

    oldest_task_q = (
        select(Task)
        .where(Task.firm_id == firm_id, Task.status != "done", Task.due_date != None)
        .order_by(Task.due_date.asc())
        .limit(1)
    )
    if staff_only:
        oldest_task_q = oldest_task_q.where(mine)
    oldest_result = (await session.execute(oldest_task_q)).scalar_one_or_none()
    oldest_pending_task = None
    if oldest_result:
        client_name = None
        if oldest_result.client_id:
            c = await session.get(Client, oldest_result.client_id)
            client_name = c.name if c else None
        oldest_pending_task = TaskRead(**oldest_result.model_dump(), client_name=client_name)

    # Firm money is an owner/maintainer concern. Staff saw it only because the
    # API returned the same payload to everyone; the staff UI never rendered it,
    # which made the exposure invisible rather than absent.
    if staff_only:
        revenue = 0
        unpaid_amount = 0.0
        unpaid_count = 0
        total_billed = 0.0
        total_collected = 0.0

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
            total_billed=total_billed,
            total_collected=total_collected,
            filings_by_type=filings_by_type,
        ),
        deadlines_today=deadlines_today,
        overdue_deadlines=overdue_deadlines,
        upcoming_deadlines=upcoming_deadlines,
        at_risk_clients=at_risk_clients,
        overdue_tasks_count=overdue_tasks_count,
        oldest_pending_task=oldest_pending_task,
    )
