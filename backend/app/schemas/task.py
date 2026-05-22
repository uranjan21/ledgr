from datetime import date, datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel


class TaskCreate(BaseModel):
    client_id: UUID | None = None
    project_id: UUID | None = None
    compliance_event_id: UUID | None = None
    title: str
    description: str | None = None
    status: str = "todo"
    priority: str = "med"
    tags: list[str] = []
    assignee_id: UUID | None = None
    assignee_ids: list[str] = []
    start_date: date | None = None
    due_date: date | None = None
    checklist: list[dict[str, Any]] = []
    is_billable: bool = True
    position: int = 0


class TaskUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    status: str | None = None
    priority: str | None = None
    tags: list[str] | None = None
    assignee_id: UUID | None = None
    assignee_ids: list[str] | None = None
    start_date: date | None = None
    due_date: date | None = None
    checklist: list[dict[str, Any]] | None = None
    is_billable: bool | None = None
    client_id: UUID | None = None
    project_id: UUID | None = None
    position: int | None = None


class TaskRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID | None
    project_id: UUID | None
    compliance_event_id: UUID | None
    title: str
    description: str | None
    status: str
    priority: str
    tags: list[str]
    assignee_id: UUID | None
    assignee_ids: list[str]
    start_date: date | None
    due_date: date | None
    checklist: list[dict[str, Any]]
    is_billable: bool
    billed_invoice_id: UUID | None
    position: int
    created_at: datetime
    updated_at: datetime
    client_name: str | None = None
    project_name: str | None = None
