import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class Firm(SQLModel, table=True):
    __tablename__ = "firms"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    name: str = Field(max_length=255)
    ca_name: str = Field(max_length=255)
    membership_no: str | None = Field(default=None, max_length=50)
    gstin: str | None = Field(default=None, max_length=15)
    address: str | None = Field(default=None)
    logo_url: str | None = Field(default=None)
    upi_id: str | None = Field(default=None, max_length=100)   # UPI VPA for QR payment
    phone: str | None = Field(default=None, max_length=20)
    # Chatbot AI policy: "auto" = silently escalate to AI when no deterministic
    # answer; "ask" = require the user to opt in (cost control).
    ai_escalation_mode: str = Field(default="auto", max_length=10)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
