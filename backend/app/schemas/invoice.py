from datetime import date, datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel

ADJUSTMENT_TYPES = ("pre_payment_discount", "cash_discount", "write_off")


class InvoiceLineItem(BaseModel):
    description: str
    quantity: float = 1
    rate: float
    amount: float


class InvoiceAdjustmentCreate(BaseModel):
    amount: float           # positive value; subtracted from subtotal+gst to get total
    adjustment_type: str    # pre_payment_discount | cash_discount | write_off
    reason: str | None = None


class InvoiceApprovalCreate(BaseModel):
    """Admin can tweak the bill (line items, discount) while approving it."""
    line_items: list[dict[str, Any]] | None = None
    subtotal: float | None = None
    gst_amount: float | None = None
    adjustment_amount: float | None = None
    adjustment_type: str | None = None
    adjustment_reason: str | None = None


class InvoiceRejectionCreate(BaseModel):
    reason: str | None = None


class InvoiceCreate(BaseModel):
    client_id: UUID
    number: str
    line_items: list[dict[str, Any]]
    subtotal: float
    gst_amount: float = 0
    total: float
    status: str = "draft"
    issued_on: date | None = None
    due_on: date | None = None


class InvoiceUpdate(BaseModel):
    number: str | None = None
    line_items: list[dict[str, Any]] | None = None
    subtotal: float | None = None
    gst_amount: float | None = None
    total: float | None = None
    status: str | None = None
    issued_on: date | None = None
    due_on: date | None = None
    paid_on: date | None = None
    payment_method: str | None = None  # upi | card | cash | bank_transfer | cheque
    payment_reference: str | None = None


class InvoiceRead(BaseModel):
    id: UUID
    firm_id: UUID
    client_id: UUID
    number: str
    line_items: list[dict[str, Any]]
    subtotal: float
    gst_amount: float
    total: float
    status: str
    issued_on: date | None
    due_on: date | None
    paid_on: date | None
    adjustment_amount: float
    adjustment_type: str | None
    adjustment_reason: str | None
    adjustment_at: datetime | None
    payment_method: str | None = None
    payment_reference: str | None = None
    created_at: datetime
    client_name: str | None = None
