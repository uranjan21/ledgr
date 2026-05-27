import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Column, JSON
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class AutomationRule(SQLModel, table=True):
    __tablename__ = "automation_rules"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    name: str = Field(max_length=255)
    trigger: str = Field(max_length=100)   # e.g. "task_overdue" | "invoice_unpaid" | "document_uploaded"
    condition: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    action: str = Field(max_length=100)    # e.g. "send_reminder" | "assign_task" | "create_invoice"
    action_config: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    is_enabled: bool = Field(default=True)
    run_count: int = Field(default=0)
    last_run_at: datetime | None = Field(default=None)
    created_by: uuid.UUID = Field(foreign_key="users.id")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
