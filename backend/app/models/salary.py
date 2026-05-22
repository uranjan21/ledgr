import uuid
from datetime import date, datetime, timezone

from sqlmodel import Field, SQLModel


class SalaryRecord(SQLModel, table=True):
    __tablename__ = "salary_records"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    user_id: uuid.UUID = Field(foreign_key="users.id", index=True)
    month: str = Field(max_length=7)              # YYYY-MM
    gross_salary: float
    deductions: float = Field(default=0)
    net_salary: float
    status: str = Field(default="pending")        # pending | paid | on_hold
    paid_on: date | None = Field(default=None)
    payment_ref: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None)
    created_by: uuid.UUID | None = Field(default=None, foreign_key="users.id")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
