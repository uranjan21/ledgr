import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class AIInteraction(SQLModel, table=True):
    __tablename__ = "ai_interactions"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    user_id: uuid.UUID = Field(foreign_key="users.id")
    kind: str = Field(default="chat")
    prompt: str | None = Field(default=None)
    response: str | None = Field(default=None)
    tokens: int | None = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
