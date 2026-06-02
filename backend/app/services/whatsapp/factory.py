"""Pick the WhatsApp provider for a firm.

Resolution order: the firm's WhatsAppConfig.provider, else the global
settings.WHATSAPP_PROVIDER. Falls back to the mock provider whenever Meta
credentials are missing — so the app never hard-fails on a misconfig.
"""
from typing import TYPE_CHECKING

from app.core.config import settings
from app.services.whatsapp.base import WhatsAppProvider
from app.services.whatsapp.mock import MockProvider

if TYPE_CHECKING:
    from app.models.whatsapp import WhatsAppConfig


def get_provider(config: "WhatsAppConfig | None" = None) -> WhatsAppProvider:
    provider = (config.provider if config and config.provider else settings.WHATSAPP_PROVIDER).lower()

    if provider == "meta":
        # Prefer the firm's own encrypted token; fall back to the global env token.
        from app.core.crypto import decrypt_secret
        token = (decrypt_secret(config.access_token_enc) if config and config.access_token_enc
                 else settings.WHATSAPP_ACCESS_TOKEN)
        pnid = (config.phone_number_id if config and config.phone_number_id
                else settings.WHATSAPP_PHONE_NUMBER_ID)
        if token and pnid:
            from app.services.whatsapp.meta import MetaCloudProvider
            return MetaCloudProvider(token, pnid, settings.WHATSAPP_API_VERSION)
        # Misconfigured Meta → safe fallback so flows still work in dev.
        return MockProvider()

    return MockProvider()
