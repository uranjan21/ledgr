"""Track every message sent for GST filing cycles."""
import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class CommunicationLog(SQLModel, table=True):
    __tablename__ = "communication_logs"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    cycle_id: uuid.UUID = Field(foreign_key="gst_filing_cycles.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)

    # Message details
    channel: str = Field(max_length=20)  # whatsapp|email|sms|phone
    message_body: str
    sent_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    sent_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")

    # Response tracking
    response_received: bool = Field(default=False)
    response_date: datetime | None = Field(default=None)
    response_content: str | None = Field(default=None)

    # Escalation flag
    is_escalated: bool = Field(default=False)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
