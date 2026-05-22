from datetime import date, datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel


class TaskCreate(BaseModel):
    client_id: UUID | None = None
    compliance_event_id: UUID | None = None
    title: str
    description: str | None = None
    status: str = "todo"
    priority: str = "med"
    assignee_id: UUID | None = None
    due_date: date | None = None
    checklist: list[dict[str, Any]] = []
    is_billable: bool = True


class TaskUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    status: str | None = None
    priority: str | None = None
    assignee_id: UUID | None = None
    due_date: date | None = None
    checklist: list[dict[str, Any]] | None = None
    is_billable: bool | None = None
    client_id: UUID | None = None


class TaskRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID | None
    compliance_event_id: UUID | None
    title: str
    description: str | None
    status: str
    priority: str
    assignee_id: UUID | None
    due_date: date | None
    checklist: list[dict[str, Any]]
    is_billable: bool
    billed_invoice_id: UUID | None
    created_at: datetime
    updated_at: datetime
    client_name: str | None = None
