import uuid
from datetime import datetime, timezone
from typing import Literal

from sqlmodel import Field, SQLModel

# Roles: owner = CA / firm admin, maintainer = senior staff, staff = employee
UserRole = Literal["owner", "maintainer", "staff"]


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    name: str = Field(max_length=255)
    email: str = Field(max_length=255, unique=True, index=True)
    role: str = Field(default="staff")  # owner | maintainer | staff
    password_hash: str
    avatar_url: str | None = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
