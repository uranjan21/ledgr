import uuid
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import Column, JSON, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class Invoice(SQLModel, table=True):
    __tablename__ = "invoices"
    # Accounting integrity: an invoice number is unique within a firm. The
    # SELECT guard in api/invoices.py is check-then-insert and races under
    # concurrent creates — this is the real constraint. Existing databases get
    # it via the index step in main.py::_run_migrations().
    __table_args__ = (UniqueConstraint("firm_id", "number", name="uq_invoices_firm_number"),)

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)
    number: str = Field(max_length=50)
    line_items: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON().with_variant(JSONB, "postgresql")))
    subtotal: float = Field(default=0)
    gst_amount: float = Field(default=0)
    total: float = Field(default=0)
    status: str = Field(default="draft")
    issued_on: date | None = Field(default=None)
    due_on: date | None = Field(default=None)
    paid_on: date | None = Field(default=None)
    payment_method: str | None = Field(default=None, max_length=30)  # upi | card | cash | bank_transfer | cheque
    payment_reference: str | None = Field(default=None, max_length=200)  # UPI ref / txn ID / cheque no.
    # Billing mismatch handling (e.g. billed 5k, client relationship-discounted to 4k).
    # total = subtotal + gst_amount - adjustment_amount.
    adjustment_amount: float = Field(default=0)
    adjustment_type: str | None = Field(default=None, max_length=30)  # pre_payment_discount | cash_discount | write_off
    adjustment_reason: str | None = Field(default=None)
    adjustment_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    adjustment_at: datetime | None = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
