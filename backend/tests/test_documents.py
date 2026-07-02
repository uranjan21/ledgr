"""Documents: upload (multipart), list/filter, fields edit, file serve, delete (RBAC), tenant isolation."""
import io
import uuid

import pytest_asyncio

from app.core.security import hash_password
from app.models.client import Client
from app.models.document import Document
from app.models.firm import Firm
from app.models.user import User


@pytest_asyncio.fixture
async def doc_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Doc Co", client_type="proprietorship"))
        await s.commit()
    return cid


@pytest_asyncio.fixture
async def other_firm_doc(session_factory):
    """A document belonging to a completely different firm."""
    firm_id, user_id, client_id, doc_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=firm_id, name="Other Co", ca_name="Other CA"))
        s.add(User(id=user_id, firm_id=firm_id, name="Other Owner", email="other-doc@test.ledgr.in",
                    role="owner", password_hash=hash_password("other1234")))
        s.add(Client(id=client_id, firm_id=firm_id, name="Other Client", client_type="proprietorship"))
        s.add(Document(id=doc_id, firm_id=firm_id, client_id=client_id, filename="foreign.pdf",
                        storage_path=f"{firm_id}/{client_id}/foreign.pdf", mime_type="application/pdf", size=10))
        await s.commit()
    return doc_id


@pytest_asyncio.fixture
async def staff_client(client, session_factory, seed):
    """A second, staff-role user in the same firm, logged in."""
    uid = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(id=uid, firm_id=seed["firm_id"], name="Staffer", email="staff-doc@test.ledgr.in",
                    role="staff", password_hash=hash_password("staff1234")))
        await s.commit()
    res = await client.post("/api/auth/login", json={"email": "staff-doc@test.ledgr.in", "password": "staff1234"})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client


async def _upload(auth_client, client_id, filename="report.pdf", content=b"%PDF-1.4 fake pdf content", mime="application/pdf"):
    files = {"file": (filename, io.BytesIO(content), mime)}
    data = {"client_id": str(client_id)}
    return await auth_client.post("/api/documents", data=data, files=files)


async def test_upload_document(auth_client, doc_client):
    res = await _upload(auth_client, doc_client)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["filename"] == "report.pdf"
    assert body["mime_type"] == "application/pdf"
    assert body["size"] > 0
    assert body["client_id"] == str(doc_client)


async def test_upload_unknown_client_404(auth_client):
    res = await _upload(auth_client, uuid.uuid4())
    assert res.status_code == 404


async def test_upload_rejects_disallowed_mime_type(auth_client, doc_client):
    files = {"file": ("virus.exe", io.BytesIO(b"MZ fake exe"), "application/x-msdownload")}
    data = {"client_id": str(doc_client)}
    res = await auth_client.post("/api/documents", data=data, files=files)
    assert res.status_code == 415


async def test_upload_rejects_empty_file(auth_client, doc_client):
    res = await _upload(auth_client, doc_client, content=b"")
    assert res.status_code == 400


async def test_upload_rejects_oversized_file(auth_client, doc_client, monkeypatch):
    from app.core.config import settings
    monkeypatch.setattr(settings, "UPLOAD_MAX_BYTES", 10)
    res = await _upload(auth_client, doc_client, content=b"this content is way more than 10 bytes")
    assert res.status_code == 413


async def test_upload_sanitizes_path_traversal_filename(auth_client, doc_client):
    res = await _upload(auth_client, doc_client, filename="../../etc/passwd.pdf")
    assert res.status_code == 201, res.text
    assert "/" not in res.json()["filename"]
    assert ".." not in res.json()["filename"]


async def test_list_documents_defaults_to_accepted_review_status(auth_client, doc_client, seed, session_factory):
    await _upload(auth_client, doc_client, filename="accepted.pdf")
    pending_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Document(id=pending_id, firm_id=seed["firm_id"], client_id=doc_client, filename="pending.pdf",
                        storage_path="x/pending.pdf", review_status="pending"))
        await s.commit()
    res = await auth_client.get("/api/documents")
    assert res.status_code == 200, res.text
    names = [d["filename"] for d in res.json()]
    assert "accepted.pdf" in names
    assert "pending.pdf" not in names

    res2 = await auth_client.get("/api/documents", params={"review_status": "pending"})
    assert res2.status_code == 200, res2.text
    names2 = [d["filename"] for d in res2.json()]
    assert "pending.pdf" in names2


async def test_list_documents_filters_by_client_and_search(auth_client, doc_client):
    await _upload(auth_client, doc_client, filename="bankstatement.pdf")
    res = await auth_client.get("/api/documents", params={"client_id": str(doc_client), "search": "bank"})
    assert res.status_code == 200, res.text
    assert any("bankstatement" in d["filename"] for d in res.json())


async def test_get_document_by_id(auth_client, doc_client):
    up = await _upload(auth_client, doc_client)
    doc_id = up.json()["id"]
    res = await auth_client.get(f"/api/documents/{doc_id}")
    assert res.status_code == 200, res.text
    assert res.json()["id"] == doc_id


async def test_get_missing_document_404(auth_client):
    res = await auth_client.get(f"/api/documents/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_get_other_firm_document_404(auth_client, other_firm_doc):
    res = await auth_client.get(f"/api/documents/{other_firm_doc}")
    assert res.status_code == 404


async def test_serve_document_file(auth_client, doc_client):
    up = await _upload(auth_client, doc_client, content=b"hello world content")
    doc_id = up.json()["id"]
    res = await auth_client.get(f"/api/documents/{doc_id}/file")
    assert res.status_code == 200, res.text
    assert res.content == b"hello world content"


async def test_update_fields(auth_client, doc_client):
    up = await _upload(auth_client, doc_client)
    doc_id = up.json()["id"]
    res = await auth_client.patch(f"/api/documents/{doc_id}/fields", json={"extracted_fields": {"pan": "ABCDE1234F"}})
    assert res.status_code == 200, res.text
    assert res.json()["extracted_fields"] == {"pan": "ABCDE1234F"}


async def test_delete_document_requires_maintainer_plus(staff_client, doc_client):
    up = await _upload(staff_client, doc_client)
    doc_id = up.json()["id"]
    res = await staff_client.delete(f"/api/documents/{doc_id}")
    assert res.status_code == 403


async def test_delete_document_as_owner(auth_client, doc_client):
    up = await _upload(auth_client, doc_client)
    doc_id = up.json()["id"]
    res = await auth_client.delete(f"/api/documents/{doc_id}")
    assert res.status_code == 204
    res2 = await auth_client.get(f"/api/documents/{doc_id}")
    assert res2.status_code == 404


async def test_delete_missing_document_404(auth_client):
    res = await auth_client.delete(f"/api/documents/{uuid.uuid4()}")
    assert res.status_code == 404
