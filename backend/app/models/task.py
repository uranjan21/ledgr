import uuid
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import Column, JSON
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class Task(SQLModel, table=True):
    __tablename__ = "tasks"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID | None = Field(default=None, foreign_key="clients.id", index=True)
    compliance_event_id: uuid.UUID | None = Field(default=None, foreign_key="compliance_events.id")
    title: str = Field(max_length=500)
    description: str | None = Field(default=None)
    status: str = Field(default="todo")
    priority: str = Field(default="med")
    assignee_id: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    due_date: date | None = Field(default=None)
    checklist: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    is_billable: bool = Field(default=True)
    billed_invoice_id: uuid.UUID | None = Field(default=None, foreign_key="invoices.id")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
