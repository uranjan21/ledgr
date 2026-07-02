"""
Sandbox.co.in-backed adapter — the intended path to a real government-portal
integration (GST return status, and per their API surface, PAN/ITR lookups).

Currently a stub: SANDBOX_API_KEY/SANDBOX_API_SECRET wiring exists in
`app.core.config.Settings` and `get_adapter()` will select this class once
both are set, but no real HTTP call is made yet. Returns an honest "error"
result rather than fabricating success — finish this by implementing the
actual Sandbox API calls per return kind (see https://www.sandbox.co.in/
docs) before treating any sync through this adapter as live.
"""
import logging

from app.models.client import Client
from app.models.gst_filing import GSTFilingCycle
from app.services.gsp.base import GSPSyncResult

logger = logging.getLogger(__name__)


class SandboxAdapter:
    """Adapter for the Sandbox.co.in GSP API. Incomplete — see module docstring."""

    def __init__(self, api_key: str, api_secret: str) -> None:
        self.api_key = api_key
        self.api_secret = api_secret
        self.base_url = "https://api.sandbox.co.in"

    async def check_status(
        self,
        client: Client,
        *,
        kind: str,
        period_label: str,
        cycle: GSTFilingCycle | None = None,
    ) -> GSPSyncResult:
        if not self.api_key or not self.api_secret:
            return GSPSyncResult(status="not_configured", error="Sandbox API keys not configured.")

        try:
            # A real implementation would: look up the client's GSTIN/PAN, map
            # `kind`+`period_label` into Sandbox's return-type/period format
            # (e.g. "042026"), and call the specific "Track Return Status"
            # endpoint via httpx.AsyncClient with a timeout + retry/backoff,
            # then parse the response into a GSPSyncResult. Not implemented —
            # no HTTP call is made, so this always reports the state below.
            return GSPSyncResult(
                status="error",
                error="Sandbox API integration is incomplete — requires real API calls mapped to client GSTIN/PAN.",
            )
        except Exception as e:
            logger.error("Sandbox API error for client %s: %s", client.id, e)
            return GSPSyncResult(status="error", error=f"API request failed: {e}")
