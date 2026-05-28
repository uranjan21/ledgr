"""
AI usage rate-limiter and input guard-rails.

Design
------
* **DB-backed** — queries the existing ``ai_interactions`` table so nothing
  extra is needed (no Redis, no cache process).  Adds one lightweight
  COUNT/SUM query per AI request; acceptable for a CA-firm scale app.
* **Two enforcement layers**
    1. Per-user limits (hourly + daily) per operation kind.
    2. Per-firm daily token budget (sum of all users in the firm).
* **Input validation** — strips / rejects oversized payloads before they
  ever reach Claude, preventing token-bombing.
* All limits live in ``settings`` so they can be tuned via env vars without
  a code change.

Usage
-----
In an API route::

    from app.core.ai_limiter import ai_limit

    @router.post("/chat")
    async def chat(
        body: ChatRequest,
        session: AsyncSession = Depends(get_session),
        firm_id: UUID = Depends(get_firm_id),
        user: User = Depends(get_current_user),
    ):
        ai_limit.validate_chat(body)          # raises 400 on bad input
        await ai_limit.check("chat", user.id, firm_id, session)   # raises 429 on quota exceeded
        ...
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings

logger = logging.getLogger(__name__)

# ─── operation → DB kind tag ──────────────────────────────────────────────────
# These must match the ``kind`` values written into ai_interactions by the routes.
_KIND_CHAT = "chat"
_KIND_BRIEF = "brief"
_KIND_EXTRACTION = "extraction"
_KIND_QA = "qa"

# "virtual" kinds — reminders / backlog / multidoc are stored as "chat" in DB;
# we distinguish them by tagging the prompt prefix and using a separate kind key.
# To avoid a schema migration we encode these as prompt-prefix checks.
_PROMPT_BACKLOG = "backlog_plan"
_PROMPT_REMINDER_PREFIX = "reminder:"
_PROMPT_MULTIDOC_PREFIX = "multi_doc_analysis:"

# Mapping: logical kind → (db_kind, optional_prompt_prefix)
# prompt_prefix=None means any row with that db_kind counts.
_KIND_SPECS: dict[str, tuple[str, str | None]] = {
    "chat":       (_KIND_CHAT,      None),
    "brief":      (_KIND_BRIEF,     None),
    "extraction": (_KIND_EXTRACTION, None),
    "qa":         (_KIND_QA,        None),
    "backlog":    (_KIND_CHAT,      _PROMPT_BACKLOG),
    "reminder":   (_KIND_CHAT,      _PROMPT_REMINDER_PREFIX),
    "multi_doc":  (_KIND_EXTRACTION, _PROMPT_MULTIDOC_PREFIX),
}

# Mapping: logical kind → (daily_limit, hourly_limit | None)
def _limits() -> dict[str, tuple[int, int | None]]:
    s = settings
    return {
        "chat":       (s.AI_LIMIT_CHAT_DAILY,       s.AI_LIMIT_CHAT_HOURLY),
        "brief":      (s.AI_LIMIT_BRIEF_DAILY,       None),
        "extraction": (s.AI_LIMIT_EXTRACTION_DAILY,  None),
        "qa":         (s.AI_LIMIT_QA_DAILY,          None),
        "backlog":    (s.AI_LIMIT_BACKLOG_DAILY,      None),
        "reminder":   (s.AI_LIMIT_REMINDER_DAILY,     None),
        "multi_doc":  (s.AI_LIMIT_MULTIDOC_DAILY,     None),
    }


# ─── helpers ──────────────────────────────────────────────────────────────────

def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


async def _count_interactions(
    session: AsyncSession,
    *,
    user_id: UUID | None,
    firm_id: UUID | None,
    since: datetime,
    db_kind: str,
    prompt_prefix: str | None,
) -> int:
    """COUNT rows in ai_interactions matching the given filters."""
    from app.models.ai_interaction import AIInteraction

    q = select(func.count()).select_from(AIInteraction).where(
        AIInteraction.created_at >= since,
    )
    if user_id is not None:
        q = q.where(AIInteraction.user_id == user_id)
    if firm_id is not None:
        q = q.where(AIInteraction.firm_id == firm_id)
    q = q.where(AIInteraction.kind == db_kind)
    if prompt_prefix is not None:
        q = q.where(AIInteraction.prompt.startswith(prompt_prefix))  # type: ignore[union-attr]

    return (await session.execute(q)).scalar() or 0


async def _sum_tokens(
    session: AsyncSession,
    *,
    firm_id: UUID,
    since: datetime,
) -> int:
    """SUM tokens for the firm within the time window."""
    from app.models.ai_interaction import AIInteraction

    q = select(func.coalesce(func.sum(AIInteraction.tokens), 0)).where(
        AIInteraction.firm_id == firm_id,
        AIInteraction.created_at >= since,
    )
    return (await session.execute(q)).scalar() or 0


# ─── public API ───────────────────────────────────────────────────────────────

class AILimiter:
    """Single object wired into all AI routes."""

    # ── quota check ───────────────────────────────────────────────────────────

    async def check(
        self,
        kind: str,
        user_id: UUID,
        firm_id: UUID,
        session: AsyncSession,
    ) -> None:
        """
        Raise ``HTTPException(429)`` when any quota is exceeded.

        Checks (in order):
          1. Per-user hourly limit (if defined for this kind).
          2. Per-user daily limit.
          3. Per-firm daily token budget.
        """
        if kind not in _KIND_SPECS:
            raise ValueError(f"Unknown AI kind: {kind!r}")

        db_kind, prompt_prefix = _KIND_SPECS[kind]
        daily_limit, hourly_limit = _limits()[kind]

        now = _utcnow()
        start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
        start_of_hour = now.replace(minute=0, second=0, microsecond=0)

        # 1. Hourly user limit
        if hourly_limit:
            count_hour = await _count_interactions(
                session,
                user_id=user_id,
                firm_id=None,
                since=start_of_hour,
                db_kind=db_kind,
                prompt_prefix=prompt_prefix,
            )
            if count_hour >= hourly_limit:
                logger.warning(
                    "AI hourly limit hit user=%s kind=%s count=%d limit=%d",
                    user_id, kind, count_hour, hourly_limit,
                )
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Hourly limit reached for this AI feature "
                        f"({count_hour}/{hourly_limit} requests this hour). "
                        "Please try again next hour."
                    ),
                    headers={"Retry-After": str(3600 - (now - start_of_hour).seconds)},
                )

        # 2. Daily user limit
        if daily_limit:
            count_day = await _count_interactions(
                session,
                user_id=user_id,
                firm_id=None,
                since=start_of_day,
                db_kind=db_kind,
                prompt_prefix=prompt_prefix,
            )
            if count_day >= daily_limit:
                logger.warning(
                    "AI daily limit hit user=%s kind=%s count=%d limit=%d",
                    user_id, kind, count_day, daily_limit,
                )
                seconds_to_midnight = int(
                    (start_of_day + timedelta(days=1) - now).total_seconds()
                )
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Daily limit reached for this AI feature "
                        f"({count_day}/{daily_limit} requests today). "
                        "Limit resets at midnight."
                    ),
                    headers={"Retry-After": str(seconds_to_midnight)},
                )

        # 3. Firm-wide daily token budget
        token_budget = settings.AI_FIRM_TOKEN_BUDGET_DAILY
        if token_budget:
            tokens_used = await _sum_tokens(session, firm_id=firm_id, since=start_of_day)
            if tokens_used >= token_budget:
                logger.warning(
                    "AI firm token budget hit firm=%s tokens=%d budget=%d",
                    firm_id, tokens_used, token_budget,
                )
                seconds_to_midnight = int(
                    (start_of_day + timedelta(days=1) - now).total_seconds()
                )
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Your firm has reached its daily AI token budget "
                        f"({tokens_used:,}/{token_budget:,} tokens used today). "
                        "Budget resets at midnight."
                    ),
                    headers={"Retry-After": str(seconds_to_midnight)},
                )

    # ── input validation ──────────────────────────────────────────────────────

    def validate_chat(self, body: Any) -> None:
        """Validate chat request body. Raises 400 on violation."""
        msg = getattr(body, "message", "") or ""
        history = getattr(body, "history", []) or []

        if not msg.strip():
            raise HTTPException(status_code=400, detail="Message cannot be empty.")

        max_chars = settings.AI_MAX_CHAT_MESSAGE_CHARS
        if len(msg) > max_chars:
            raise HTTPException(
                status_code=400,
                detail=f"Message too long ({len(msg):,} chars). Maximum is {max_chars:,} characters.",
            )

        max_turns = settings.AI_MAX_CHAT_HISTORY_TURNS
        if len(history) > max_turns * 2:  # each turn = 2 messages (user + assistant)
            raise HTTPException(
                status_code=400,
                detail=f"History too long ({len(history)} messages). Maximum is {max_turns} conversation turns.",
            )

        # Sanitise history entries — drop oversized messages rather than reject
        per_msg_limit = 1_000
        for i, turn in enumerate(history):
            if isinstance(turn, dict):
                content = turn.get("content", "")
                if isinstance(content, str) and len(content) > per_msg_limit:
                    # Truncate silently — old history, user can't fix it
                    history[i]["content"] = content[:per_msg_limit] + " …[truncated]"

    def validate_qa(self, body: Any) -> None:
        question = getattr(body, "question", "") or ""
        if not question.strip():
            raise HTTPException(status_code=400, detail="Question cannot be empty.")
        max_chars = settings.AI_MAX_QA_QUESTION_CHARS
        if len(question) > max_chars:
            raise HTTPException(
                status_code=400,
                detail=f"Question too long ({len(question):,} chars). Maximum is {max_chars:,} characters.",
            )

    def validate_reminder(self, body: Any) -> None:
        context = getattr(body, "context", "") or ""
        max_chars = settings.AI_MAX_REMINDER_CONTEXT_CHARS
        if len(context) > max_chars:
            raise HTTPException(
                status_code=400,
                detail=f"Context too long ({len(context):,} chars). Maximum is {max_chars:,} characters.",
            )

    def validate_multi_doc(self, body: Any) -> None:
        purpose = getattr(body, "purpose", "") or ""
        max_chars = settings.AI_MAX_MULTIDOC_PURPOSE_CHARS
        if len(purpose) > max_chars:
            raise HTTPException(
                status_code=400,
                detail=f"Purpose too long ({len(purpose):,} chars). Maximum is {max_chars:,} characters.",
            )
        doc_ids = getattr(body, "document_ids", []) or []
        if not doc_ids:
            raise HTTPException(status_code=400, detail="At least one document is required.")
        if len(doc_ids) > 20:
            raise HTTPException(status_code=400, detail="Maximum 20 documents per analysis.")


# Singleton — import and use everywhere.
ai_limit = AILimiter()
