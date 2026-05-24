import uuid
from datetime import date, datetime, timezone

from sqlalchemy import Column, JSON
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class Client(SQLModel, table=True):
    __tablename__ = "clients"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    name: str = Field(max_length=255)
    client_type: str = Field(default="individual")
    pan: str | None = Field(default=None, max_length=10)
    gstin: str | None = Field(default=None, max_length=15)
    cin: str | None = Field(default=None, max_length=21)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=20)
    address: str | None = Field(default=None)
    status: str = Field(default="active")
    tags: list[str] = Field(default_factory=list, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    onboarded_on: date | None = Field(default=None)
    assigned_user_id: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    # GST workflow fields
    gst_frequency: str | None = Field(default=None, max_length=20)   # monthly/quarterly/annually
    mobile: str | None = Field(default=None, max_length=20)           # WhatsApp/primary mobile
    priority: str = Field(default="medium", max_length=10)            # high/medium/low
    # Recurring billing
    billing_amount: float | None = Field(default=None)
    billing_frequency: str | None = Field(default=None, max_length=20)  # monthly/quarterly/annually
    # Portal credentials (plain text — CA's internal use)
    portal_username: str | None = Field(default=None, max_length=255)
    portal_password_hint: str | None = Field(default=None, max_length=255)
    # Communication preferences
    preferred_communication_channel: str = Field(
        default="whatsapp",
        max_length=20
    )  # whatsapp|email|sms|phone
    communication_notes: str | None = Field(default=None)
    is_archived: bool = Field(default=False)
    deleted_at: datetime | None = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
