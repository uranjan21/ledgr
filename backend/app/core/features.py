"""Which optional surfaces of the product are switched on.

Two features are implemented in this codebase but deliberately switched off for
the public release — the Claude-backed AI features and government portal sync.
Why, and what is left to do on each, is in ``DEVELOPMENT_LOG.md``; this
module is only the switch.

Flags rather than deleted code, for two reasons. Turning a feature back on
becomes a config change instead of an archaeology exercise. And the interface
reads these same flags from ``GET /api/features``, so the API and the UI cannot
disagree about whether something is live — the failure mode we are trying to
avoid is a button that exists and does nothing.

The messages below are read by end users, so they say "coming soon" rather than
"disabled" or "not configured": from the outside, a feature the product has not
shipped yet is not an error.
"""
from fastapi import HTTPException, status

from app.core.config import settings

AI_COMING_SOON = (
    "AI features are coming soon and are switched off in this release. "
    "Everything else in Ledgr works without them."
)

GOVT_SYNC_COMING_SOON = (
    "Automatic government-portal sync is coming soon. For now, file on the "
    "portal and mark the return filed in Filing Hub."
)


def ai_enabled() -> bool:
    """True only when AI is switched on *and* a key is present.

    Both halves matter: the flag is the product decision, the key is the
    deployment detail. Reporting AI as available with no key behind it would
    put a working button in front of a 503.
    """
    return bool(settings.AI_ENABLED and settings.ANTHROPIC_API_KEY)


def govt_sync_enabled() -> bool:
    """True only when sync is switched on and a GSP adapter can be built.

    Without the sandbox credentials ``get_adapter()`` returns the manual
    adapter, which never reaches a real portal — so sync is not actually
    available however the flag is set.
    """
    return bool(
        settings.GOVT_SYNC_ENABLED
        and settings.SANDBOX_API_KEY
        and settings.SANDBOX_API_SECRET
    )


def require_ai() -> None:
    """Guard every route that would reach the model.

    Raises 503 with the coming-soon message. 503 and not 404 because the route
    exists and will answer once the feature ships; 503 and not 501 because the
    AI routes already use 503 for "no key", so callers — including the
    frontend's own toast handling — need only one status to recognise.
    """
    if not settings.AI_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=AI_COMING_SOON,
        )


def feature_flags() -> dict[str, bool]:
    """The payload behind ``GET /api/features``, and the UI's single source."""
    return {"ai": ai_enabled(), "govt_portal_sync": govt_sync_enabled()}
