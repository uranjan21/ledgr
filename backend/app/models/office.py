import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class Office(SQLModel, table=True):
    __tablename__ = "offices"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    name: str = Field(max_length=255)
    address: str | None = Field(default=None)
    city: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=30)
    gstin: str | None = Field(default=None, max_length=20)
    is_primary: bool = Field(default=False)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
