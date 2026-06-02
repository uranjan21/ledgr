"""
Keep the onboarding document checklist in sync with documents that actually arrive.

The checklist (DocumentChecklist) is the list of documents a client is *required*
to provide, defined at onboarding from service templates. Its "pending" count must
reflect reality: when a real document is received (uploaded, or accepted from
WhatsApp) and the AI has classified it, the matching required item should flip to
'received' automatically — so "pending" always means "still genuinely missing".
"""
import re
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.document import Document
from app.models.document_checklist import DocumentChecklist


def _norm(s: str | None) -> str:
    """Normalize a doc class/type to a comparable key: lowercase alnum + underscores."""
    return re.sub(r"[^a-z0-9]+", "_", (s or "").lower()).strip("_")


async def auto_receive_for_document(session: AsyncSession, doc: Document) -> DocumentChecklist | None:
    """If `doc`'s AI class matches a still-pending required checklist item for the
    same client, mark that item received and link the document. Best-effort,
    idempotent; returns the matched item or None. Caller commits.
    """
    target = _norm(doc.doc_class)
    if not target:
        return None

    items = (await session.execute(
        select(DocumentChecklist).where(
            DocumentChecklist.firm_id == doc.firm_id,
            DocumentChecklist.client_id == doc.client_id,
            DocumentChecklist.status.in_(["pending", "reminded"]),
        )
    )).scalars().all()
    if not items:
        return None

    # Prefer required items; match on normalized doc_type (exact, else substring).
    def matches(item: DocumentChecklist) -> bool:
        t = _norm(item.doc_type)
        return bool(t) and (t == target or t in target or target in t)

    candidates = sorted((i for i in items if matches(i)), key=lambda i: (not i.required, i.doc_type))
    if not candidates:
        return None

    item = candidates[0]
    item.status = "received"
    item.received_date = datetime.now(timezone.utc)
    item.document_id = doc.id
    item.updated_at = datetime.now(timezone.utc)
    session.add(item)
    return item
