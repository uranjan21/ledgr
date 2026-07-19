"""
Multi-document consolidated analysis endpoint.
Reads extracted data from N selected documents, sends to Claude with a stated purpose,
returns a structured report: summary, consolidated table, checklist, action items.
"""
import json
import re
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.ai.claude_client import call_claude
from app.core.ai_limiter import ai_limit
from app.core.database import get_session
from app.core.deps import get_current_user, get_firm_id
from app.models.document import Document
from app.models.user import User

router = APIRouter(prefix="/ai", tags=["ai"])


class MultiDocRequest(BaseModel):
    document_ids: list[UUID]
    purpose: str = ""          # e.g. "File GSTR-3B for April 2026"


@router.post("/analyze-documents")
async def analyze_multiple_documents(
    body: MultiDocRequest,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
    user: User = Depends(get_current_user),
):
    ai_limit.validate_multi_doc(body)
    await ai_limit.check("multi_doc", user.id, firm_id, session)

    # Fetch all docs, enforce firm scope
    # For unanalyzed docs, attempt to read raw text from storage
    from pathlib import Path
    STORAGE_DIR = Path("storage")

    def try_read_text(storage_path: str, mime_type: str | None) -> str | None:
        """Try to extract text from local file for context."""
        try:
            # Portal/WhatsApp uploads store "local/<firm>/..." while the file
            # actually lives at "storage/<firm>/..." — same handling as ai.py.
            local = STORAGE_DIR / storage_path.removeprefix("local/")
            if not local.exists():
                return None
            content = local.read_bytes()
            if mime_type and "pdf" in mime_type:
                import pdfplumber, io
                text = ""
                with pdfplumber.open(io.BytesIO(content)) as pdf:
                    for page in pdf.pages[:5]:  # first 5 pages
                        t = page.extract_text()
                        if t:
                            text += t + "\n"
                return text[:3000] if text else None
            elif mime_type and ("sheet" in mime_type or "excel" in mime_type or storage_path.endswith(".xlsx")):
                import openpyxl, io
                wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True)
                rows = []
                for ws in wb.worksheets:
                    for row in list(ws.iter_rows(values_only=True))[:50]:
                        cleaned = [str(c) for c in row if c is not None]
                        if cleaned:
                            rows.append(" | ".join(cleaned))
                return "\n".join(rows[:100]) if rows else None
            elif mime_type and ("word" in mime_type or "docx" in mime_type or storage_path.endswith(".docx")):
                import docx, io
                doc_obj = docx.Document(io.BytesIO(content))
                text = "\n".join(p.text for p in doc_obj.paragraphs if p.text.strip())
                return text[:3000] if text else None
            elif not mime_type or "text" in mime_type or storage_path.endswith(".txt") or storage_path.endswith(".csv"):
                return content.decode("utf-8", errors="ignore")[:3000]
        except Exception:
            import logging
            logging.getLogger(__name__).warning("Failed to extract text from document", exc_info=True)
        return None

    # Batch-fetch all requested docs in one query instead of one round-trip each.
    res = await session.execute(
        select(Document).where(
            Document.id.in_(body.document_ids),
            Document.firm_id == firm_id,
        )
    )
    docs_by_id = {d.id: d for d in res.scalars().all()}

    docs_data = []
    for doc_id in body.document_ids:
        doc = docs_by_id.get(doc_id)
        if not doc:
            raise HTTPException(status_code=404, detail=f"Document {doc_id} not found")

        raw_text = None
        # If no AI analysis yet, try to read raw content for richer context
        if not doc.ai_summary and not doc.extracted_fields:
            raw_text = try_read_text(doc.storage_path, doc.mime_type)

        docs_data.append({
            "id": str(doc.id),
            "filename": doc.filename,
            "doc_class": doc.doc_class or "unknown",
            "ai_summary": doc.ai_summary or "",
            "extracted_fields": doc.extracted_fields or {},
            "raw_text": raw_text,
        })

    # Build combined context — include raw text for unanalyzed docs
    doc_context = ""
    for i, d in enumerate(docs_data, 1):
        doc_context += f"\n--- Document {i}: {d['filename']} (Type: {d['doc_class']}) ---\n"
        if d['ai_summary']:
            doc_context += f"AI Summary: {d['ai_summary']}\n"
        if d['extracted_fields']:
            doc_context += "Extracted fields:\n"
            for k, v in d['extracted_fields'].items():
                if k not in ('urgent', 'urgency_reason'):
                    doc_context += f"  {k}: {v}\n"
        if d.get('raw_text'):
            doc_context += f"Raw content (first 3000 chars):\n{d['raw_text']}\n"
        if not d['ai_summary'] and not d['extracted_fields'] and not d.get('raw_text'):
            doc_context += "⚠️ This document has not been analyzed yet and could not be read. Run AI analysis on it first for best results.\n"

    purpose_line = f"Work purpose / context: {body.purpose}" if body.purpose else "No specific purpose stated — provide a general analysis."

    prompt = f"""You are an expert CA assistant. Analyze the following {len(docs_data)} documents together and produce a consolidated report.

{purpose_line}

DOCUMENTS:
{doc_context}

Produce a comprehensive consolidated report in this exact JSON structure:
{{
  "summary": "2-3 paragraph executive summary of all documents together, highlighting key findings relevant to the stated purpose",
  "consolidated_table": [
    {{"property": "field name", "value": "value", "source": "filename", "doc_type": "type"}}
  ],
  "cross_document_insights": [
    "Key insight spanning multiple documents (e.g. total TDS, reconciliation points)"
  ],
  "checklist": [
    {{"item": "description", "status": "available|missing|needs_verification", "source": "filename or null"}}
  ],
  "action_items": [
    {{"priority": "high|medium|low", "action": "specific action the CA should take", "reason": "why"}}
  ],
  "missing_information": ["List of data points that are absent but needed for the stated purpose"],
  "warnings": ["Any discrepancies, red flags, or items needing attention across documents"]
}}

Be specific, accurate, and cite the source document for each data point.
DISCLAIMER: All analysis is AI-generated. Verify against original documents before filing.
Only output valid JSON."""

    try:
        text, tokens = await call_claude(prompt, max_tokens=4000)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=f"AI not configured: {exc}")

    clean = re.sub(r"^```(?:json)?\s*", "", text.strip(), flags=re.MULTILINE)
    clean = re.sub(r"\s*```\s*$", "", clean.strip(), flags=re.MULTILINE)
    try:
        report = json.loads(clean)
    except json.JSONDecodeError:
        report = {
            "summary": text,
            "consolidated_table": [],
            "cross_document_insights": [],
            "checklist": [],
            "action_items": [],
            "missing_information": [],
            "warnings": ["Could not parse structured report — see summary above."],
        }

    # Log the AI interaction
    from app.models.ai_interaction import AIInteraction
    interaction = AIInteraction(
        firm_id=firm_id, user_id=user.id, kind="extraction",
        prompt=f"multi_doc_analysis:{len(docs_data)}_docs:{body.purpose[:60]}",
        response=text[:500], tokens=tokens,
    )
    session.add(interaction)
    await session.commit()

    return {
        "report": report,
        "documents_analyzed": [{"id": d["id"], "filename": d["filename"], "type": d["doc_class"]} for d in docs_data],
        "tokens_used": tokens,
        "purpose": body.purpose,
    }
