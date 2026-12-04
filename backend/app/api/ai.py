import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import storage
from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.core.ai_limiter import ai_limit
from app.core.features import AI_COMING_SOON, require_ai
from app.models.ai_interaction import AIInteraction
from app.models.user import User
from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/usage")
async def get_ai_usage(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    """Return today's AI usage for the current user and the firm, plus the limits."""
    from datetime import datetime, timezone, timedelta
    from sqlalchemy import func, select
    from app.models.ai_interaction import AIInteraction

    now = datetime.now(timezone.utc)
    start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start_of_hour = now.replace(minute=0, second=0, microsecond=0)

    async def _count(kind: str, user_scoped: bool, since: datetime) -> int:
        q = select(func.count()).select_from(AIInteraction).where(
            AIInteraction.created_at >= since,
            AIInteraction.kind == kind,
        )
        if user_scoped:
            q = q.where(AIInteraction.user_id == user.id)
        else:
            q = q.where(AIInteraction.firm_id == firm_id)
        return (await session.execute(q)).scalar() or 0

    async def _tokens_firm(since: datetime) -> int:
        q = select(func.coalesce(func.sum(AIInteraction.tokens), 0)).where(
            AIInteraction.firm_id == firm_id,
            AIInteraction.created_at >= since,
        )
        return (await session.execute(q)).scalar() or 0

    s = settings
    return {
        "user": {
            "chat":      {"used": await _count("chat",       True, start_of_day), "limit": s.AI_LIMIT_CHAT_DAILY,       "window": "day"},
            "chat_hour": {"used": await _count("chat",       True, start_of_hour), "limit": s.AI_LIMIT_CHAT_HOURLY,     "window": "hour"},
            "brief":     {"used": await _count("brief",      True, start_of_day), "limit": s.AI_LIMIT_BRIEF_DAILY,      "window": "day"},
            "extraction":{"used": await _count("extraction", True, start_of_day), "limit": s.AI_LIMIT_EXTRACTION_DAILY, "window": "day"},
            "qa":        {"used": await _count("qa",         True, start_of_day), "limit": s.AI_LIMIT_QA_DAILY,         "window": "day"},
        },
        "firm": {
            "tokens": {
                "used":  await _tokens_firm(start_of_day),
                "limit": s.AI_FIRM_TOKEN_BUDGET_DAILY,
                "window": "day",
            },
        },
        "resets_at": (start_of_day + timedelta(days=1)).isoformat(),
    }


class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []
    force_ai: bool = False  # user explicitly opted into an AI answer (mode="ask")


class ReminderRequest(BaseModel):
    client_id: UUID
    context: str = ""


class DocumentQARequest(BaseModel):
    document_id: UUID
    question: str


@router.get("/daily-brief")
async def get_daily_brief(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    require_ai()
    await ai_limit.check("brief", user.id, firm_id, session)

    from app.ai.daily_brief import generate_daily_brief
    brief, tokens = await generate_daily_brief(firm_id, session)

    interaction = AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="brief",
        prompt="daily_brief", response=str(brief), tokens=tokens,
    )
    session.add(interaction)
    await session.commit()

    return brief


@router.post("/chat")
async def chat(
    body: ChatRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    ai_limit.validate_chat(body)

    # 1) Deterministic first — FAQ knowledge base + live-data queries. Zero tokens.
    #    Skipped when the user explicitly forced an AI answer.
    if not body.force_ai:
        from app.ai.chatbot_router import route_message
        hit = await route_message(firm_id, body.message, session)
        if hit:
            return {"response": hit.response, "tokens": 0, "source": hit.source}

        # 2) No deterministic answer. Honour the firm's escalation policy.
        from app.models.firm import Firm
        firm = await session.get(Firm, firm_id)
        if firm and firm.ai_escalation_mode == "ask":
            return {
                "response": (
                    "I couldn't answer that from your data or the built-in FAQ. "
                    "I can ask the AI assistant — that uses AI credits."
                ),
                "tokens": 0,
                "source": "needs_ai",
            }

    # 3) Nothing deterministic matched and AI is off. Answer 200, not 503:
    #    the FAQ and live-data replies above are real features, so failing the
    #    whole panel over one question it cannot answer yet would misrepresent
    #    what the assistant does. force_ai lands here too, by design.
    if not settings.AI_ENABLED:
        return {"response": AI_COMING_SOON, "tokens": 0, "source": "coming_soon"}

    # 4) Escalate to the AI copilot (auto mode, or user opted in).
    await ai_limit.check("chat", user.id, firm_id, session)
    from app.ai.copilot import firm_copilot
    response_text, tokens = await firm_copilot(
        firm_id, body.message, body.history, session, user_role=user.role
    )

    interaction = AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="chat",
        prompt=body.message[:500], response=response_text, tokens=tokens,
    )
    session.add(interaction)
    await session.commit()

    return {"response": response_text, "tokens": tokens, "source": "ai"}


@router.get("/backlog-plan")
async def get_backlog_plan(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    require_ai()
    await ai_limit.check("backlog", user.id, firm_id, session)

    from app.ai.backlog_planner import plan_backlog
    try:
        plan, tokens = await plan_backlog(firm_id, session)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=f"AI not configured: {exc}")

    interaction = AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="chat",
        prompt="backlog_plan", response=str(plan), tokens=tokens,
    )
    session.add(interaction)
    await session.commit()

    return plan


@router.post("/draft-reminder")
async def draft_reminder(
    body: ReminderRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    require_ai()
    ai_limit.validate_reminder(body)
    await ai_limit.check("reminder", user.id, firm_id, session)

    from app.ai.reminder_drafter import draft_client_reminder
    try:
        draft, tokens = await draft_client_reminder(body.client_id, body.context, session, firm_id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=f"AI not configured: {exc}")

    interaction = AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="chat",
        prompt=f"reminder:{body.client_id}", response=draft, tokens=tokens,
    )
    session.add(interaction)
    await session.commit()

    return {"draft": draft, "tokens": tokens}


@router.post("/extract-document/{document_id}")
async def extract_doc(
    document_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    require_ai()
    await ai_limit.check("extraction", user.id, firm_id, session)

    from app.models.document import Document
    doc = await session.get(Document, document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")

    file_content = storage.load(doc.storage_path) or b""

    # Guard: never run extraction on empty content — surface a clean error instead
    # of silently producing a garbage/empty AI result.
    if not file_content:
        raise HTTPException(status_code=404, detail="Document file is unavailable in storage")

    from app.ai.document_extraction import extract_document
    try:
        result = await extract_document(document_id, file_content, session)
    except RuntimeError as exc:
        # No API key configured — same contract as every other AI route.
        raise HTTPException(status_code=503, detail=f"AI not configured: {exc}") from exc
    except Exception as exc:
        # The file could not be parsed before the model was ever called. That is
        # a problem with the uploaded document, not an upstream failure, so
        # report it as a client error and do not echo the parser's exception
        # class back to the caller.
        logger.warning(
            "Document extraction failed for %s (%s)", document_id, doc.filename, exc_info=True
        )
        raise HTTPException(
            status_code=422,
            detail=(
                "This document could not be read for extraction. It may be corrupt, "
                "password-protected, or a scan with no extractable text."
            ),
        ) from exc

    interaction = AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="extraction",
        prompt=f"extract:{doc.filename}", response=str(result), tokens=result.get("tokens_used", 0),
    )
    session.add(interaction)

    # Now that the AI has classified the document, tick off the matching required
    # checklist item so the onboarding "pending" list reflects what's truly missing.
    from app.services.checklist_sync import auto_receive_for_document
    await session.refresh(doc)
    matched = await auto_receive_for_document(session, doc)
    await session.commit()

    if matched is not None:
        result["checklist_received"] = {"id": str(matched.id), "label": matched.label}
    return result


@router.post("/document-qa")
async def document_qa(
    body: DocumentQARequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    require_ai()
    ai_limit.validate_qa(body)
    await ai_limit.check("qa", user.id, firm_id, session)

    from app.models.document import Document
    doc = await session.get(Document, body.document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")

    context = (
        f"Document: {doc.filename}\n"
        f"Class: {doc.doc_class}\n"
        f"Summary: {doc.ai_summary}\n"
        f"Extracted fields: {doc.extracted_fields}"
    )

    from app.ai.claude_client import call_claude
    prompt = f"""Based on this document information, answer the user's question.

{context}

Question: {body.question}

Answer concisely and accurately. If the information is not available in the extracted data, say so.
DISCLAIMER: This is AI-extracted information. Always verify against the original document."""

    try:
        response_text, tokens = await call_claude(prompt, model=settings.ANTHROPIC_SMALL_MODEL)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=f"AI not configured: {exc}")

    interaction = AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="qa",
        prompt=body.question[:500], response=response_text, tokens=tokens,
    )
    session.add(interaction)
    await session.commit()

    return {"answer": response_text, "tokens": tokens}
