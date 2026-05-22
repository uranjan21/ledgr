from uuid import UUID
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.ai_interaction import AIInteraction
from app.models.user import User
from app.core.config import settings

router = APIRouter(prefix="/ai", tags=["ai"])


class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []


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
    from app.ai.daily_brief import generate_daily_brief
    brief, tokens = await generate_daily_brief(firm_id, session)

    interaction = AIInteraction(firm_id=firm_id, user_id=user.id, kind="brief", prompt="daily_brief", response=str(brief), tokens=tokens)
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
    from app.ai.copilot import firm_copilot
    response_text, tokens = await firm_copilot(firm_id, body.message, body.history, session, user_role=user.role)

    interaction = AIInteraction(firm_id=firm_id, user_id=user.id, kind="chat", prompt=body.message, response=response_text, tokens=tokens)
    session.add(interaction)
    await session.commit()

    return {"response": response_text, "tokens": tokens}


@router.get("/backlog-plan")
async def get_backlog_plan(
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    from app.ai.backlog_planner import plan_backlog
    plan, tokens = await plan_backlog(firm_id, session)

    interaction = AIInteraction(firm_id=firm_id, user_id=user.id, kind="chat", prompt="backlog_plan", response=str(plan), tokens=tokens)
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
    from app.ai.reminder_drafter import draft_client_reminder
    draft, tokens = await draft_client_reminder(body.client_id, body.context, session)

    interaction = AIInteraction(firm_id=firm_id, user_id=user.id, kind="chat", prompt=f"reminder:{body.client_id}", response=draft, tokens=tokens)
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
    from app.models.document import Document
    doc = await session.get(Document, document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")

    file_content = b""
    if doc.storage_path.startswith("local/"):
        local_path = Path("storage") / doc.storage_path.removeprefix("local/")
        if local_path.exists():
            file_content = local_path.read_bytes()
    else:
        try:
            from app.core.config import settings
            from supabase import create_client
            sb = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
            file_content = sb.storage.from_("documents").download(doc.storage_path)
        except Exception:
            pass

    if not file_content:
        raise HTTPException(status_code=400, detail="Could not retrieve file content. Re-upload this document so CA-Desk can store it locally or in Supabase Storage before AI analysis.")

    from app.ai.document_extraction import extract_document
    try:
        result = await extract_document(document_id, file_content, session)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI extraction failed: {type(exc).__name__}: {str(exc)[:240]}") from exc

    interaction = AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="extraction",
        prompt=f"extract:{doc.filename}", response=str(result), tokens=result.get("tokens_used", 0),
    )
    session.add(interaction)
    await session.commit()

    return result


@router.post("/document-qa")
async def document_qa(
    body: DocumentQARequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    from app.models.document import Document
    doc = await session.get(Document, body.document_id)
    if not doc or doc.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Document not found")

    context = f"Document: {doc.filename}\nClass: {doc.doc_class}\nSummary: {doc.ai_summary}\nExtracted fields: {doc.extracted_fields}"

    from app.ai.claude_client import call_claude
    prompt = f"""Based on this document information, answer the user's question.

{context}

Question: {body.question}

Answer concisely and accurately. If the information is not available in the extracted data, say so.
DISCLAIMER: This is AI-extracted information. Always verify against the original document."""

    response_text, tokens = await call_claude(prompt, model=settings.ANTHROPIC_SMALL_MODEL)

    interaction = AIInteraction(firm_id=firm_id, user_id=user.id, kind="qa", prompt=body.question, response=response_text, tokens=tokens)
    session.add(interaction)
    await session.commit()

    return {"answer": response_text, "tokens": tokens}
