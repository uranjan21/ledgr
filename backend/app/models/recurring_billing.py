import uuid
from datetime import date, datetime, timezone

from sqlmodel import Field, SQLModel


class RecurringBilling(SQLModel, table=True):
    """Per-client recurring billing configuration."""
    __tablename__ = "recurring_billings"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)

    service_name: str = Field(max_length=255)         # "GST Filing", "ITR", etc.
    amount: float = Field(default=0)
    frequency: str = Field(max_length=20)             # monthly/quarterly/annually

    next_billing_date: date
    last_billed_date: date | None = Field(default=None)
    last_invoice_date: date | None = Field(default=None)
    invoice_auto_enabled: bool = Field(default=True)
    is_active: bool = Field(default=True)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
