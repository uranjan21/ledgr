"""Configurable reminder message templates per firm."""
import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class ReminderTemplate(SQLModel, table=True):
    __tablename__ = "reminder_templates"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)

    name: str = Field(max_length=255)  # "First reminder", "Urgent follow-up"
    channel: str = Field(max_length=20)  # whatsapp|email|sms
    body_template: str  # {client_name}, {period}, {frequency}, {return_type}

    is_active: bool = Field(default=True)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
