"""
GSP (GST Suvidha Provider) / government-portal adapter interface.

Serves both GST filing-cycle sync (Filing Hub's GSTFilingCycle workflow) and
the generic compliance-event sync (Deadlines/Compliance calendar — TDS, ITR,
ROC, notices, and the read-only GST mirror). No GSP/tax-API partner is
finalized yet (confirmed with the firm), so `get_adapter()` returns
`ManualGSPAdapter` — it can't reach any real government portal and always
reports "not_configured". Swap in a real client (ClearTax, MasterGST, Cygnet,
Sandbox.co.in, etc.) later by implementing `GSPAdapter` and returning it from
`get_adapter()`; nothing else (scheduler job, models, API, UI) needs to change.

Do NOT attempt to automate login to gst.gov.in or the income-tax/MCA portals
directly (OTP/CAPTCHA, not sanctioned by the respective authorities) — a real
integration must go through a licensed GSP/API partner.
"""
from dataclasses import dataclass
from typing import Protocol

from app.models.client import Client
from app.models.gst_filing import GSTFilingCycle


@dataclass
class GSPSyncResult:
    status: str  # ok | error | not_configured
    filed: bool = False
    acknowledgement_number: str | None = None
    error: str | None = None


class GSPAdapter(Protocol):
    async def check_status(
        self,
        client: Client,
        *,
        kind: str,
        period_label: str,
        cycle: GSTFilingCycle | None = None,
    ) -> GSPSyncResult:
        ...


def to_govt_status(result: GSPSyncResult) -> str:
    """Canonical uppercase status vocabulary used by ComplianceEvent.govt_sync_status.

    `result.status` ("ok"/"error"/"not_configured") reflects whether the adapter
    call itself succeeded — "ok" still means "pending" unless `result.filed` is
    also true. Kept separate from GSTFilingCycle.last_sync_status (which stays
    lowercase, untouched, for FilingHubPage's existing checks) — this mapping
    only applies at the ComplianceEvent mirror boundary.
    """
    if result.status == "ok":
        return "FILED" if result.filed else "PENDING"
    if result.status == "not_configured":
        return "NOT_CONFIGURED"
    return "ERROR"
