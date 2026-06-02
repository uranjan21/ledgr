"""Checklist auto-sync: a received+classified document ticks off its required item."""
import uuid

import pytest_asyncio

from app.models.client import Client
from app.models.document import Document
from app.models.document_checklist import DocumentChecklist
from app.services.checklist_sync import auto_receive_for_document, _norm


def test_norm():
    assert _norm("Bank Statement") == "bank_statement"
    assert _norm("GSTR-2A / 2B") == "gstr_2a_2b"
    assert _norm(None) == ""


@pytest_asyncio.fixture
async def cl_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Sync Co", client_type="proprietorship"))
        await s.commit()
    return cid


async def test_classified_doc_marks_matching_item_received(cl_client, seed, session_factory):
    item_id, doc_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(DocumentChecklist(id=item_id, firm_id=seed["firm_id"], client_id=cl_client,
                                doc_type="bank_statement", label="Bank Statement", status="pending"))
        s.add(Document(id=doc_id, firm_id=seed["firm_id"], client_id=cl_client, filename="b.pdf",
                       storage_path="local/b", doc_class="Bank Statement"))
        await s.commit()

    async with session_factory() as s:
        doc = await s.get(Document, doc_id)
        matched = await auto_receive_for_document(s, doc)
        await s.commit()
        assert matched is not None and matched.id == item_id

    async with session_factory() as s:
        item = await s.get(DocumentChecklist, item_id)
        assert item.status == "received"
        assert item.document_id == doc_id
        assert item.received_date is not None


async def test_no_match_leaves_checklist_untouched(cl_client, seed, session_factory):
    item_id, doc_id = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(DocumentChecklist(id=item_id, firm_id=seed["firm_id"], client_id=cl_client,
                                doc_type="form_16", label="Form 16", status="pending"))
        s.add(Document(id=doc_id, firm_id=seed["firm_id"], client_id=cl_client, filename="x.pdf",
                       storage_path="local/x", doc_class="bank_statement"))
        await s.commit()
    async with session_factory() as s:
        doc = await s.get(Document, doc_id)
        matched = await auto_receive_for_document(s, doc)
        assert matched is None
        item = await s.get(DocumentChecklist, item_id)
        assert item.status == "pending"


async def test_unclassified_doc_is_noop(cl_client, seed, session_factory):
    doc_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Document(id=doc_id, firm_id=seed["firm_id"], client_id=cl_client, filename="x.pdf",
                       storage_path="local/x", doc_class=None))
        await s.commit()
    async with session_factory() as s:
        doc = await s.get(Document, doc_id)
        assert await auto_receive_for_document(s, doc) is None
