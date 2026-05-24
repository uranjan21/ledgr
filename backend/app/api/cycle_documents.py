"""Document linking to filing cycles."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_session
from app.core.deps import get_firm_id
from app.models.cycle_document_link import CycleDocumentLink
from app.models.gst_filing import GSTFilingCycle

router = APIRouter(prefix="/cycle-documents", tags=["cycle-documents"])


@router.get("/{cycle_id}", response_model=list[dict])
async def get_cycle_documents(
    cycle_id: UUID,
    session: AsyncSession = Depends(get_session),
    firm_id: UUID = Depends(get_firm_id),
):
    """Get all documents linked to a filing cycle."""
    cycle = await session.get(GSTFilingCycle, cycle_id)
    if not cycle or cycle.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Cycle not found")

    q = select(CycleDocumentLink).where(CycleDocumentLink.cycle_id == cycle_id)
    result = await session.execute(q)
    links = result.scalars().all()

    return [
        {
            "id": str(link.id),
            "document_id": str(link.document_id),
            "is_relevant": link.is_relevant,
            "notes": link.notes,
            "uploaded_at": link.uploaded_at.isoformat(),
        }
        for link in links
    ]
