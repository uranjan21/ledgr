import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Column, JSON
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class TaskTemplate(SQLModel, table=True):
    __tablename__ = "task_templates"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    name: str = Field(max_length=255)
    description: str | None = Field(default=None)
    compliance_type: str | None = Field(default=None, max_length=50)  # GST | TDS | ITR | ROC | Audit
    default_priority: str = Field(default="med")
    default_tags: list[str] = Field(default_factory=list, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    checklist: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    is_recurring: bool = Field(default=False)
    recurrence_period: str | None = Field(default=None, max_length=30)  # weekly|monthly|quarterly|half_yearly|yearly
    created_by: uuid.UUID = Field(foreign_key="users.id")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
