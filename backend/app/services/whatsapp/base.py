"""Provider-agnostic WhatsApp interface.

Concrete providers (mock, Meta Cloud API) implement this so the rest of the app
never depends on a specific vendor. Swap providers via settings / per-firm config.
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class SendResult:
    message_id: str | None
    status: str                 # sent | queued | failed
    error: str | None = None


@dataclass
class InboundMedia:
    media_id: str
    mime_type: str
    filename: str | None = None


@dataclass
class InboundMessage:
    """A single inbound message parsed from a provider webhook payload."""
    wa_message_id: str
    from_number: str
    phone_number_id: str        # business number that received it → routes to a firm
    msg_type: str               # text | document | image
    text: str | None = None
    media: InboundMedia | None = None


class WhatsAppProvider(ABC):
    """Outbound send + media download. Inbound parsing is provider-specific
    (see each provider's parse_webhook)."""

    name: str = "base"

    @abstractmethod
    async def send_text(self, to: str, body: str) -> SendResult: ...

    @abstractmethod
    async def send_document(
        self,
        to: str,
        *,
        filename: str,
        link: str | None = None,
        content: bytes | None = None,
        mime_type: str = "application/pdf",
        caption: str | None = None,
    ) -> SendResult: ...

    @abstractmethod
    async def download_media(self, media_id: str) -> tuple[bytes, str]:
        """Return (content_bytes, mime_type) for an inbound media id."""
        ...
