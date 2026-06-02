"""WhatsApp integration models — conversation log + per-firm provider config."""
import uuid
from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class WhatsAppMessage(SQLModel, table=True):
    """Every inbound/outbound WhatsApp message — the conversation thread per client."""
    __tablename__ = "whatsapp_messages"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True)
    client_id: uuid.UUID | None = Field(default=None, foreign_key="clients.id", index=True)

    direction: str = Field(max_length=10)            # inbound | outbound
    wa_message_id: str | None = Field(default=None, max_length=128, index=True)
    from_number: str | None = Field(default=None, max_length=30)
    to_number: str | None = Field(default=None, max_length=30)

    msg_type: str = Field(default="text", max_length=20)   # text | document | image | template
    body: str | None = Field(default=None)
    media_id: str | None = Field(default=None, max_length=200)
    document_id: uuid.UUID | None = Field(default=None, foreign_key="documents.id")

    status: str = Field(default="received", max_length=20)  # received|queued|sent|delivered|read|failed
    error: str | None = Field(default=None)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class WhatsAppConfig(SQLModel, table=True):
    """Per-firm WhatsApp settings. Secrets (access token, app secret) live in env;
    this stores the non-secret routing/display config + toggles."""
    __tablename__ = "whatsapp_configs"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    firm_id: uuid.UUID = Field(foreign_key="firms.id", index=True, unique=True)

    enabled: bool = Field(default=False)
    provider: str = Field(default="mock", max_length=20)   # mock | meta
    # Meta routing: inbound webhooks carry phone_number_id → map to this firm.
    phone_number_id: str | None = Field(default=None, max_length=64, index=True)
    waba_id: str | None = Field(default=None, max_length=64)
    business_number: str | None = Field(default=None, max_length=30)  # display only

    # Per-firm credentials (so each firm uses its OWN number/token, set self-serve).
    # access_token + app_secret are encrypted at rest (see app/core/crypto.py).
    # verify_token is a non-secret challenge string the firm pastes into Meta.
    access_token_enc: str | None = Field(default=None)
    app_secret_enc: str | None = Field(default=None)
    verify_token: str | None = Field(default=None, max_length=255)
    connected_at: datetime | None = Field(default=None)

    auto_send_reminders: bool = Field(default=False)

    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
