"""
GSP (GST Suvidha Provider) adapter interface.

No GSP/tax-API partner is finalized yet (confirmed with the firm), so
`get_adapter()` returns `ManualGSPAdapter` — it can't reach the real GST
portal and always reports "not_configured". Swap in a real client (ClearTax,
MasterGST, Cygnet, etc.) later by implementing `GSPAdapter` and returning it
from `get_adapter()`; nothing else (scheduler job, model, API, UI) needs to
change.

Do NOT attempt to automate login to gst.gov.in directly (OTP/CAPTCHA, and not
sanctioned by GSTN) — a real integration must go through a licensed GSP API.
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
    async def check_status(self, client: Client, cycle: GSTFilingCycle) -> GSPSyncResult:
        ...
