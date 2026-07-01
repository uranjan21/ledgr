from app.services.gsp.base import GSPAdapter, GSPSyncResult
from app.services.gsp.manual import ManualGSPAdapter

__all__ = ["GSPAdapter", "GSPSyncResult", "get_adapter"]


def get_adapter() -> GSPAdapter:
    """Single swap point for plugging in a real GSP/tax-API client later."""
    return ManualGSPAdapter()
