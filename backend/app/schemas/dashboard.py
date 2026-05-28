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


class DashboardResponse(BaseModel):
    stats: DashboardStats
    deadlines_today: list[ComplianceEventRead]
    overdue_deadlines: list[ComplianceEventRead]
    at_risk_clients: list[dict]
    overdue_tasks_count: int
    oldest_pending_task: TaskRead | None
    ai_brief: dict | None = None
