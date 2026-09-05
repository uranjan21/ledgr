"""Client Portal: PUBLIC (unauthenticated) client-facing endpoints, keyed by client_id alone.
No auth_client here — these are hit directly with `client`. Also covers the portal's own
IP-based rate limiter, which is otherwise unexercised by the rest of the suite."""
import io
import uuid
from datetime import date, timedelta

import pytest_asyncio

from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document
from app.models.invoice import Invoice


@pytest_asyncio.fixture
async def portal_client_row(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Portal Co", client_type="proprietorship",
                      pan="ABCDE1234F"))
        await s.commit()
    return cid


@pytest_asyncio.fixture
async def archived_portal_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Archived Portal Co",
                      client_type="proprietorship", is_archived=True))
        await s.commit()
    return cid


async def test_portal_info(client, portal_client_row, seed):
    res = await client.get(f"/api/portal/{portal_client_row}/info")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["client_id"] == str(portal_client_row)
    assert body["client_name"] == "Portal Co"
    assert body["firm_name"] == "Test & Co"
    assert body["pan"] == "ABCDE1234F"


async def test_portal_info_unknown_client_404(client):
    res = await client.get(f"/api/portal/{uuid.uuid4()}/info")
    assert res.status_code == 404


async def test_portal_info_archived_client_404(client, archived_portal_client):
    res = await client.get(f"/api/portal/{archived_portal_client}/info")
    assert res.status_code == 404


async def test_portal_documents_list(client, portal_client_row, seed, session_factory):
    async with session_factory() as s:
        s.add(Document(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=portal_client_row,
                        filename="invoice.pdf", storage_path="x/invoice.pdf"))
        await s.commit()
    res = await client.get(f"/api/portal/{portal_client_row}/documents")
    assert res.status_code == 200, res.text
    docs = res.json()
    assert len(docs) == 1
    assert docs[0]["filename"] == "invoice.pdf"
    assert docs[0]["status"] == "pending"  # ai_analyzed_at is None


async def test_portal_documents_unknown_client_404(client):
    res = await client.get(f"/api/portal/{uuid.uuid4()}/documents")
    assert res.status_code == 404


async def test_portal_upload_document(client, portal_client_row):
    files = {"file": ("bankstatement.pdf", io.BytesIO(b"%PDF-1.4 fake"), "application/pdf")}
    data = {"doc_class": "bank_statement"}
    res = await client.post(f"/api/portal/{portal_client_row}/documents", data=data, files=files)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["filename"] == "bankstatement.pdf"
    assert body["status"] == "pending"


async def test_portal_uploaded_file_is_readable_by_the_firm(
    client, auth_client, portal_client_row, session_factory
):
    """Regression: a client-portal upload must be servable back to the CA.

    Portal uploads used to record `storage_path="local/<firm>/..."` while the
    bytes sat at `storage/<firm>/...`, so `GET /documents/{id}/file` looked in
    `storage/local/<firm>/...`, missed, and returned a text placeholder instead
    of the document the client had just sent.
    """
    files = {"file": ("statement.pdf", io.BytesIO(b"%PDF-1.4 portal payload"), "application/pdf")}
    upload = await client.post(f"/api/portal/{portal_client_row}/documents", files=files)
    assert upload.status_code == 200, upload.text
    doc_id = upload.json()["id"]

    served = await auth_client.get(f"/api/documents/{doc_id}/file")
    assert served.status_code == 200, served.text
    assert served.content == b"%PDF-1.4 portal payload"
    assert served.headers["content-type"].startswith("application/pdf")


async def test_portal_upload_rejects_disallowed_mime(client, portal_client_row):
    files = {"file": ("bad.exe", io.BytesIO(b"MZ"), "application/x-msdownload")}
    res = await client.post(f"/api/portal/{portal_client_row}/documents", files=files)
    assert res.status_code == 415


async def test_portal_upload_unknown_client_404(client):
    files = {"file": ("x.pdf", io.BytesIO(b"%PDF-1.4"), "application/pdf")}
    res = await client.post(f"/api/portal/{uuid.uuid4()}/documents", files=files)
    assert res.status_code == 404


async def test_portal_invoices_excludes_drafts(client, portal_client_row, seed, session_factory):
    async with session_factory() as s:
        s.add(Invoice(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=portal_client_row,
                       number="INV-SENT", total=1000, status="sent", issued_on=date.today()))
        s.add(Invoice(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=portal_client_row,
                       number="INV-DRAFT", total=500, status="draft"))
        await s.commit()
    res = await client.get(f"/api/portal/{portal_client_row}/invoices")
    assert res.status_code == 200, res.text
    numbers = [inv["number"] for inv in res.json()]
    assert "INV-SENT" in numbers
    assert "INV-DRAFT" not in numbers


async def test_portal_deadlines(client, portal_client_row, seed, session_factory):
    today = date.today()
    async with session_factory() as s:
        s.add(ComplianceEvent(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=portal_client_row,
                               kind="gst", title="GSTR-3B", due_date=today - timedelta(days=1), status="overdue"))
        s.add(ComplianceEvent(id=uuid.uuid4(), firm_id=seed["firm_id"], client_id=portal_client_row,
                               kind="itr", title="ITR filing", due_date=today + timedelta(days=5), status="upcoming"))
        await s.commit()
    res = await client.get(f"/api/portal/{portal_client_row}/deadlines")
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body) == 2
    overdue_entry = next(e for e in body if e["title"] == "GSTR-3B")
    assert overdue_entry["is_overdue"] is True
    upcoming_entry = next(e for e in body if e["title"] == "ITR filing")
    assert upcoming_entry["is_overdue"] is False


async def test_portal_deadlines_unknown_client_404(client):
    res = await client.get(f"/api/portal/{uuid.uuid4()}/deadlines")
    assert res.status_code == 404


async def test_portal_does_not_require_auth_header(client, portal_client_row):
    """Sanity check: no Authorization header is attached (unlike auth_client)."""
    assert "Authorization" not in client.headers
    res = await client.get(f"/api/portal/{portal_client_row}/info")
    assert res.status_code == 200, res.text


# ── Rate limiting ─────────────────────────────────────────────────────────────

async def test_portal_rate_limiter_blocks_after_threshold(client, portal_client_row):
    """The portal router applies a router-level 30 calls/60s IP rate limit.
    The FastAPI dependency closes over the module's `_portal_limiter` instance at
    import time (`Depends(rate_limit_dep(_portal_limiter))`), so reassigning the
    module attribute wouldn't affect already-registered routes — mutate the
    existing instance's config in place instead."""
    import app.api.portal as portal_module
    limiter = portal_module._portal_limiter
    original_max_calls, original_period = limiter.max_calls, limiter.period
    limiter.max_calls, limiter.period = 2, 60
    limiter._buckets.clear()
    try:
        r1 = await client.get(f"/api/portal/{portal_client_row}/info")
        r2 = await client.get(f"/api/portal/{portal_client_row}/info")
        r3 = await client.get(f"/api/portal/{portal_client_row}/info")
        assert r1.status_code == 200
        assert r2.status_code == 200
        assert r3.status_code == 429
        assert "Retry-After" in r3.headers
    finally:
        limiter.max_calls, limiter.period = original_max_calls, original_period
        limiter._buckets.clear()


async def test_portal_upload_rate_limiter_stricter_than_general(client, portal_client_row):
    """Upload endpoint has its own tighter limiter (5/min) layered on top of the
    router-level one; shrink it in place (see note above) to verify it engages."""
    import app.api.portal as portal_module
    limiter = portal_module._portal_upload_limiter
    original_max_calls, original_period = limiter.max_calls, limiter.period
    limiter.max_calls, limiter.period = 1, 60
    limiter._buckets.clear()
    try:
        files1 = {"file": ("a.pdf", io.BytesIO(b"%PDF-1.4 a"), "application/pdf")}
        files2 = {"file": ("b.pdf", io.BytesIO(b"%PDF-1.4 b"), "application/pdf")}
        r1 = await client.post(f"/api/portal/{portal_client_row}/documents", files=files1)
        r2 = await client.post(f"/api/portal/{portal_client_row}/documents", files=files2)
        assert r1.status_code == 200, r1.text
        assert r2.status_code == 429
    finally:
        limiter.max_calls, limiter.period = original_max_calls, original_period
        limiter._buckets.clear()
