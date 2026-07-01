import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class ClientCredential(SQLModel, table=True):
    """Encrypted portal login stored per client (GST portal, e-filing, MCA, TRACES, etc.)."""
    __tablename__ = "client_credentials"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID = Field(foreign_key="clients.id", index=True)

    label: str = Field(max_length=100)  # "GST Portal", "Income Tax e-Filing", "MCA", "TRACES", ...
    username: str | None = Field(default=None, max_length=255)
    password_encrypted: str | None = Field(default=None)
    notes: str | None = Field(default=None)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
