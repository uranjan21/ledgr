import uuid
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import Column, JSON
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class Invoice(SQLModel, table=True):
    __tablename__ = "invoices"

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
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
