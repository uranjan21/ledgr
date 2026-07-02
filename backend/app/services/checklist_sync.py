"""
Keep the onboarding document checklist in sync with documents that actually arrive,
and keep Filing Hub cycle readiness in sync with the checklist.

The checklist (DocumentChecklist) is the list of documents a client is *required*
to provide, defined at onboarding from service templates. Its "pending" count must
reflect reality: when a real document is received (uploaded, or accepted from
WhatsApp) and the AI has classified it, the matching required item should flip to
'received' automatically — so "pending" always means "still genuinely missing".

The checklist is also the SINGLE owner of document status for the Filing Hub:
GSTFilingCycle.doc_status is *derived* from the client's GST checklist (see
checklist_doc_state / api.gst_filing.recompute_doc_status), never edited on the
Filing page. Every code path that changes checklist state must call
sync_gst_cycles_for_client so the two pages can never drift.
"""
import re
from collections.abc import Sequence
from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.models.document import Document
from app.models.document_checklist import DocumentChecklist
from app.models.gst_filing import GSTFilingCycle


def checklist_doc_state(items: Sequence[DocumentChecklist]) -> str:
    """Collapse a client's checklist (for one service) into the Filing Hub's
    doc-readiness vocabulary. N/A items don't count; a client with nothing
    applicable tracked has no documents to wait for, so docs never block filing.

      all applicable items received -> received
      some received                 -> partially_received
      none received                 -> not_received
      nothing applicable            -> received
    """
    applicable = [i for i in items if i.status != "not_applicable"]
    if not applicable:
        return "received"
    received = sum(1 for i in applicable if i.status == "received")
    if received == len(applicable):
        return "received"
    if received > 0:
        return "partially_received"
    return "not_received"


async def sync_gst_cycles_for_client(
    session: AsyncSession, firm_id: UUID, client_id: UUID
) -> None:
    """Re-derive doc readiness for every open GST cycle of this client from the
    client's GST checklist. Idempotent; caller commits."""
    # Local import: api.gst_filing imports this module (function-level) too.
    from app.api.gst_filing import recompute_doc_status

    cycles = (await session.execute(
        select(GSTFilingCycle).where(
            GSTFilingCycle.firm_id == firm_id,
            GSTFilingCycle.client_id == client_id,
            GSTFilingCycle.status != "filed",
        )
    )).scalars().all()
    for cycle in cycles:
        await recompute_doc_status(cycle, session)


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

    # Checklist changed → mirror readiness onto the client's open filing cycles.
    await session.flush()
    await sync_gst_cycles_for_client(session, doc.firm_id, doc.client_id)
    return item
