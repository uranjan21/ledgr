from app.models.client import Client
from app.models.gst_filing import GSTFilingCycle
from app.services.gsp.base import GSPSyncResult


class ManualGSPAdapter:
    """Default adapter while no GSP/tax-API partner is configured.

    Never reaches out to the real GST portal. Every sync attempt reports
    "not_configured" with a clear, actionable error so the Filing Hub can
    tell the CA exactly why status wasn't auto-fetched — use the "Open GST
    Portal" + "Mark as Filed" manual flow instead until a real GSP is wired
    up here.
    """

    async def check_status(self, client: Client, cycle: GSTFilingCycle) -> GSPSyncResult:
        return GSPSyncResult(
            status="not_configured",
            error="No GSP/tax-API integration configured yet — file on the government portal and use 'Mark as Filed'.",
        )
