import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Column, JSON
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class ReminderConfig(SQLModel, table=True):
    __tablename__ = "reminder_configs"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True, unique=True)
    # Days before due date to send auto-reminders (e.g. [7, 3, 1])
    reminder_days_before: list[int] = Field(default_factory=lambda: [7, 3, 1], sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    # Default channels
    default_channel: str = Field(default="whatsapp", max_length=30)
    # Escalation after X days overdue
    escalation_after_days: int = Field(default=3)
    # Auto-send toggle
    auto_send_enabled: bool = Field(default=False)
    # Working hours
    working_hours_start: str = Field(default="09:00", max_length=5)
    working_hours_end: str = Field(default="18:00", max_length=5)
    # Additional config blob
    extra: dict[str, Any] | None = Field(default=None, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
