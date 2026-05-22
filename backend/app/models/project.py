import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class Project(SQLModel, table=True):
    __tablename__ = "projects"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    name: str = Field(max_length=255)
    description: str | None = Field(default=None)
    color: str = Field(default="#114b3f", max_length=20)
    status: str = Field(default="active")  # active | completed | archived
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
