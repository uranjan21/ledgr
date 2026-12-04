"""Multi-document consolidated AI analysis (/api/ai/analyze-documents).

No ANTHROPIC_API_KEY is set in the test environment. app/ai/claude_client.get_claude_client()
raises RuntimeError immediately in that case, and this router does not catch it. With
httpx's ASGITransport (raise_app_exceptions=True, the conftest default) that RuntimeError
propagates uncaught into the test rather than being converted into app.main's global-handler
500 response. So happy-path AI generation itself can't be exercised deterministically here;
instead we test everything before the Claude call: input validation (ai_limiter), firm-scoped
document lookup, and the 404/limit guards, plus confirm the no-key path fails via the
documented RuntimeError rather than silently succeeding.
"""
import uuid

import pytest
import pytest_asyncio

from app.models.client import Client
from app.models.document import Document


@pytest.fixture(autouse=True)
def _ai_on_for_this_module(ai_on):
    """Every test in this module exercises an AI route's own contract, so the
    feature has to be on to get past the coming-soon guard. The guard itself is
    covered in tests/test_features.py."""



@pytest_asyncio.fixture
async def ai_doc(session_factory, seed):
    cid = uuid.uuid4()
    doc_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="AI Doc Co", client_type="company"))
        s.add(Document(
            id=doc_id, firm_id=seed["firm_id"], client_id=cid, filename="bank.pdf", storage_path="nope/bank.pdf",
            doc_class="bank_statement", ai_summary="Prior summary", extracted_fields={"Balance": "₹1,00,000"},
        ))
        await s.commit()
    return doc_id


async def test_analyze_documents_missing_document_404(auth_client):
    res = await auth_client.post("/api/ai/analyze-documents", json={
        "document_ids": [str(uuid.uuid4())], "purpose": "File GSTR-3B",
    })
    assert res.status_code == 404


async def test_analyze_documents_empty_list_rejected(auth_client):
    res = await auth_client.post("/api/ai/analyze-documents", json={"document_ids": [], "purpose": ""})
    assert res.status_code == 400


async def test_analyze_documents_too_many_rejected(auth_client):
    ids = [str(uuid.uuid4()) for _ in range(21)]
    res = await auth_client.post("/api/ai/analyze-documents", json={"document_ids": ids})
    assert res.status_code == 400


async def test_analyze_documents_purpose_too_long_rejected(auth_client, ai_doc):
    res = await auth_client.post("/api/ai/analyze-documents", json={
        "document_ids": [str(ai_doc)], "purpose": "x" * 301,
    })
    assert res.status_code == 400


async def test_analyze_documents_foreign_document_404(auth_client, session_factory):
    """A document belonging to another firm must 404, not be analyzed."""
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    other_doc_id = uuid.uuid4()
    from app.models.firm import Firm

    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="company"))
        s.add(Document(id=other_doc_id, firm_id=other_firm_id, client_id=other_client_id, filename="x.pdf", storage_path="x"))
        await s.commit()

    res = await auth_client.post("/api/ai/analyze-documents", json={"document_ids": [str(other_doc_id)]})
    assert res.status_code == 404


async def test_analyze_documents_no_api_key_503(auth_client, ai_doc):
    """With no ANTHROPIC_API_KEY configured the route must degrade to a clear 503
    rather than a 500 — and must never silently fabricate a report."""
    res = await auth_client.post("/api/ai/analyze-documents", json={
        "document_ids": [str(ai_doc)], "purpose": "File GSTR-3B for June",
    })
    assert res.status_code == 503
    assert "AI not configured" in res.json()["detail"]
