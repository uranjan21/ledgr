import base64
import json
import logging
import re
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.claude_client import call_claude, get_claude_client
from app.core.config import settings

logger = logging.getLogger(__name__)
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.task import Task
from app.models.timeline import TimelineEntry


def extract_text_from_pdf(content: bytes) -> str:
    try:
        import pdfplumber
        import io
        text = ""
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + "\n"
        return text
    except ImportError:
        return ""  # pdfplumber not available - fall through to vision


def extract_text_from_docx(content: bytes) -> str:
    try:
        import docx
        import io
        doc = docx.Document(io.BytesIO(content))
        return "\n".join(p.text for p in doc.paragraphs)
    except ImportError:
        return ""


def extract_text_from_xlsx(content: bytes) -> str:
    try:
        import openpyxl
        import io
        wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True)
        text_parts = []
        for ws in wb.worksheets:
            for row in ws.iter_rows(values_only=True):
                text_parts.append(" | ".join(str(c) for c in row if c is not None))
        return "\n".join(text_parts)
    except ImportError:
        return ""


async def classify_document(text: str) -> tuple[str, int]:
    prompt = f"""Classify this document into one of these categories:
- gst_notice
- form_16
- bank_statement
- invoice
- pan_card
- financial_statement
- itr_acknowledgement
- tds_certificate
- other

Document text (first 2000 chars):
{text[:2000]}

Respond with just the category name, nothing else."""

    from app.core.config import settings
    result, tokens = await call_claude(prompt, model=settings.ANTHROPIC_SMALL_MODEL, max_tokens=50)
    return result.strip().lower(), tokens


async def extract_fields(text: str, doc_class: str) -> tuple[dict, str, int]:
    prompt = f"""You are analyzing a {doc_class} document for a Chartered Accountant in India.

Extract key fields from this document and provide a 2-3 line plain English summary.

Document text:
{text[:4000]}

Respond in JSON:
{{
  "fields": {{...extracted key-value pairs relevant to this document type...}},
  "summary": "2-3 line summary",
  "urgent": true/false,
  "urgency_reason": "reason if urgent, e.g. reply deadline",
  "deadline_date": "YYYY-MM-DD if a deadline is detected, null otherwise"
}}

For GST notices: extract GSTIN, notice type, reference number, reply due date.
For Form 16: extract PAN, TAN, gross salary, total TDS.
For invoices: extract vendor, GSTIN, amount, tax, date.
For bank statements: extract account number (last 4 digits only), period, opening/closing balance.

Only output valid JSON."""

    from app.core.config import settings
    result, tokens = await call_claude(prompt, model=settings.ANTHROPIC_REASONING_MODEL, max_tokens=1500)
    # Strip markdown code fences Claude sometimes wraps around JSON
    clean = re.sub(r"^```(?:json)?\s*", "", result.strip(), flags=re.MULTILINE)
    clean = re.sub(r"\s*```\s*$", "", clean.strip(), flags=re.MULTILINE)
    try:
        parsed = json.loads(clean)
    except json.JSONDecodeError:
        parsed = {"fields": {}, "summary": "Could not extract fields", "urgent": False}

    return parsed.get("fields", {}), parsed.get("summary", ""), tokens


async def extract_document(document_id: UUID, file_content: bytes, session: AsyncSession) -> dict:
    doc = await session.get(Document, document_id)
    if not doc:
        return {"error": "Document not found"}

    total_tokens = 0
    text = ""

    # When no file is available (e.g. demo/seeded documents), build context from
    # existing metadata so re-analysis still produces a meaningful result.
    if not file_content:
        parts = [f"Document filename: {doc.filename}"]
        if doc.doc_class:
            parts.append(f"Document type: {doc.doc_class}")
        if doc.ai_summary:
            parts.append(f"Previous summary: {doc.ai_summary}")
        if doc.extracted_fields:
            parts.append(f"Previously extracted fields: {json.dumps(doc.extracted_fields)}")
        text = "\n".join(parts) if len(parts) > 1 else ""

    if not text and file_content:
        if doc.mime_type and "pdf" in doc.mime_type:
            text = extract_text_from_pdf(file_content)
        elif doc.mime_type and ("word" in doc.mime_type or "docx" in doc.mime_type):
            text = extract_text_from_docx(file_content)
        elif doc.mime_type and ("excel" in doc.mime_type or "spreadsheet" in doc.mime_type):
            text = extract_text_from_xlsx(file_content)
        elif not doc.mime_type or "text" in doc.mime_type:
            try:
                text = file_content.decode("utf-8", errors="ignore")
            except Exception:
                text = ""

    # Fallback: use Claude vision for images or when text extraction fails
    if not text and file_content and doc.mime_type and ("image" in doc.mime_type or "pdf" in doc.mime_type):
        logger.info("No text extracted — using Claude vision for %s (mime: %s)", doc.filename, doc.mime_type)
        client = get_claude_client()
        b64 = base64.b64encode(file_content).decode()
        media_type = doc.mime_type if "image" in doc.mime_type else "application/pdf"
        response = await client.messages.create(
            model=settings.ANTHROPIC_REASONING_MODEL,
            max_tokens=2000,
            messages=[{
                "role": "user",
                "content": [
                    {"type": "image", "source": {"type": "base64", "media_type": media_type, "data": b64}},
                    {"type": "text", "text": "Extract all text content from this document image. Return just the text."},
                ],
            }],
        )
        text = response.content[0].text if response.content else ""
        total_tokens += (response.usage.input_tokens or 0) + (response.usage.output_tokens or 0)

    if not text:
        text = "(No text could be extracted)"

    doc_class, class_tokens = await classify_document(text)
    total_tokens += class_tokens

    fields, summary, extract_tokens = await extract_fields(text, doc_class)
    total_tokens += extract_tokens

    from datetime import datetime, timezone
    doc.doc_class = doc_class
    doc.ai_summary = summary
    doc.extracted_fields = fields
    doc.ai_analyzed_at = datetime.now(timezone.utc)
    session.add(doc)

    if fields.get("urgent") or fields.get("deadline_date"):
        deadline_date = fields.get("deadline_date")
        if deadline_date:
            from datetime import date as d
            try:
                deadline = d.fromisoformat(deadline_date)
                event = ComplianceEvent(
                    firm_id=doc.firm_id,
                    client_id=doc.client_id,
                    kind="other",
                    title=f"Deadline from {doc.filename}: {fields.get('urgency_reason', 'Review required')}",
                    due_date=deadline,
                    status="upcoming",
                )
                session.add(event)
                await session.flush()

                task = Task(
                    firm_id=doc.firm_id,
                    client_id=doc.client_id,
                    compliance_event_id=event.id,
                    title=f"URGENT: {fields.get('urgency_reason', 'Review document')} - {doc.filename}",
                    priority="urgent",
                    due_date=deadline,
                )
                session.add(task)

                timeline = TimelineEntry(
                    firm_id=doc.firm_id,
                    client_id=doc.client_id,
                    entry_type="system",
                    summary=f"AI detected urgent deadline ({deadline}) from {doc.filename}",
                )
                session.add(timeline)
            except ValueError:
                logger.warning("Failed to parse date or create timeline for urgent document: %s", doc.filename, exc_info=True)

    await session.commit()
    return {
        "doc_class": doc_class,
        "summary": summary,
        "fields": fields,
        "tokens_used": total_tokens,
    }
