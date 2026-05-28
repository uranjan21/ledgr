from pydantic import BaseModel

from app.schemas.compliance import ComplianceEventRead
from app.schemas.task import TaskRead


class DashboardStats(BaseModel):
    active_clients: int
    tasks_done_this_week: int
    revenue_billed_this_month: float
    documents_pending_review: int
    # Filing completion
    filings_done_this_month: int = 0
    filings_total_this_month: int = 0
    # Outstanding receivables
    unpaid_invoices_amount: float = 0.0
    unpaid_invoices_count: int = 0
    # All-time financials
    total_billed: float = 0.0
    total_collected: float = 0.0
    # Compliance breakdown by filing type
    filings_by_type: dict = {}  # {type: {total, filed, pending}}


class DashboardResponse(BaseModel):
    stats: DashboardStats
    deadlines_today: list[ComplianceEventRead]
    overdue_deadlines: list[ComplianceEventRead]
    upcoming_deadlines: list[ComplianceEventRead]   # next 7 days, not today
    at_risk_clients: list[dict]
    overdue_tasks_count: int
    oldest_pending_task: TaskRead | None
    ai_brief: dict | None = None
