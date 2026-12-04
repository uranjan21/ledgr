from app.core.config import settings
from app.services.gsp.base import GSPAdapter, GSPSyncResult, to_govt_status
from app.services.gsp.manual import ManualGSPAdapter

__all__ = ["GSPAdapter", "GSPSyncResult", "get_adapter", "to_govt_status"]


def get_adapter() -> GSPAdapter:
    """Single swap point for plugging in a real GSP/tax-API client later.

    GOVT_SYNC_ENABLED is checked first on purpose: portal sync is switched off
    for this release, and a sandbox credential left in an environment file must
    not be enough to start calling a real portal on a firm's behalf.
    """
    if (
        settings.GOVT_SYNC_ENABLED
        and settings.SANDBOX_API_KEY
        and settings.SANDBOX_API_SECRET
    ):
        from app.services.gsp.sandbox import SandboxAdapter
        return SandboxAdapter(settings.SANDBOX_API_KEY, settings.SANDBOX_API_SECRET)
    return ManualGSPAdapter()
