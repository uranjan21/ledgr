"""Documents linked to a GST filing cycle — read-only listing."""
import uuid

import pytest_asyncio

from app.models.client import Client
from app.models.cycle_document_link import CycleDocumentLink
from app.models.document import Document
from app.models.gst_filing import GSTFilingCycle


@pytest_asyncio.fixture
async def cycle_with_docs(session_factory, seed):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    cycle_id = uuid.uuid4()
    doc_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=firm_id, name="Cycle Co", client_type="company"))
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=firm_id, client_id=client_id, period="2026-06",
            frequency="monthly", return_type="GSTR-3B",
        ))
        s.add(Document(id=doc_id, firm_id=firm_id, client_id=client_id, filename="sales.pdf", storage_path="x"))
        s.add(CycleDocumentLink(firm_id=firm_id, cycle_id=cycle_id, document_id=doc_id, is_relevant=True, notes="Sales register"))
        await s.commit()
    return cycle_id, doc_id


async def test_get_cycle_documents(auth_client, cycle_with_docs):
    cycle_id, doc_id = cycle_with_docs
    res = await auth_client.get(f"/api/cycle-documents/{cycle_id}")
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body) == 1
    assert body[0]["document_id"] == str(doc_id)
    assert body[0]["is_relevant"] is True
    assert body[0]["notes"] == "Sales register"


async def test_get_cycle_documents_missing_cycle_404(auth_client):
    res = await auth_client.get(f"/api/cycle-documents/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_get_cycle_documents_tenant_isolated(auth_client, session_factory):
    """A cycle belonging to a different firm must 404, not leak its documents."""
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    other_cycle_id = uuid.uuid4()
    from app.models.firm import Firm

    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="company"))
        s.add(GSTFilingCycle(
            id=other_cycle_id, firm_id=other_firm_id, client_id=other_client_id,
            period="2026-06", frequency="monthly",
        ))
        await s.commit()

    res = await auth_client.get(f"/api/cycle-documents/{other_cycle_id}")
    assert res.status_code == 404
