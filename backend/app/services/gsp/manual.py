from app.models.client import Client
from app.models.gst_filing import GSTFilingCycle
from app.services.gsp.base import GSPSyncResult


class ManualGSPAdapter:
    """Default adapter while no GSP/tax-API partner is configured.

    Never reaches out to any real government portal. Every sync attempt
    deterministically reports "not_configured" with a clear, actionable
    error — for GST, use the "Open GST Portal" + "Mark as Filed" manual flow
    in Filing Hub; for other kinds, file manually and update status directly
    on the relevant Filing Hub tab, until a real GSP/tax-API is wired up here.
    """

    async def check_status(
        self,
        client: Client,
        *,
        kind: str,
        period_label: str,
        cycle: GSTFilingCycle | None = None,
    ) -> GSPSyncResult:
        return GSPSyncResult(
            status="not_configured",
            error="No GSP/tax-API integration configured yet — file manually and update status yourself.",
        )
