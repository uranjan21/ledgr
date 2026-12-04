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
            # Worded for the CA reading it in Filing Hub, not for us: from their
            # side this is a feature we have not shipped, not a failed call.
            # The status string stays "not_configured" — Filing Hub and
            # tests/test_ssot_sync.py both key off it.
            error=(
                "Automatic portal sync is coming soon. File on the government "
                "portal, then mark the return filed here."
            ),
        )
