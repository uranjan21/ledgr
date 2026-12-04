"""Client messages: draft-then-review workflow (email/WhatsApp/SMS), AI drafting, tenant isolation."""
import uuid
from unittest.mock import AsyncMock, patch

import pytest_asyncio

from app.models.client import Client
from app.models.client_message import ClientMessage
from app.models.firm import Firm


@pytest_asyncio.fixture
async def msg_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Message Co", client_type="proprietorship",
                      email="msgclient@test.in"))
        await s.commit()
    return cid


@pytest_asyncio.fixture
async def other_firm_message(session_factory):
    firm_id, client_id, msg_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=firm_id, name="Other Co", ca_name="Other CA"))
        s.add(Client(id=client_id, firm_id=firm_id, name="Other Client", client_type="proprietorship"))
        s.add(ClientMessage(id=msg_id, firm_id=firm_id, client_id=client_id, body="Foreign message"))
        await s.commit()
    return msg_id


async def test_create_message(auth_client, msg_client):
    res = await auth_client.post("/api/messages", json={
        "client_id": str(msg_client), "channel": "email", "trigger": "custom",
        "subject": "Reminder", "body": "Please send your bank statement.",
    })
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["status"] == "draft"
    assert body["client_name"] == "Message Co"
    assert body["sent_at"] is None


async def test_create_message_unknown_client_404(auth_client):
    res = await auth_client.post("/api/messages", json={"client_id": str(uuid.uuid4()), "body": "Hi"})
    assert res.status_code == 404


async def test_list_messages(auth_client, msg_client):
    await auth_client.post("/api/messages", json={"client_id": str(msg_client), "body": "Msg 1"})
    await auth_client.post("/api/messages", json={"client_id": str(msg_client), "body": "Msg 2"})
    res = await auth_client.get("/api/messages")
    assert res.status_code == 200, res.text
    assert len(res.json()) == 2


async def test_list_messages_filter_by_client_and_status(auth_client, msg_client, seed, session_factory):
    other_client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=other_client_id, firm_id=seed["firm_id"], name="Other Msg Client", client_type="proprietorship"))
        await s.commit()
    await auth_client.post("/api/messages", json={"client_id": str(msg_client), "body": "For msg_client"})
    await auth_client.post("/api/messages", json={"client_id": str(other_client_id), "body": "For other"})

    res = await auth_client.get("/api/messages", params={"client_id": str(msg_client)})
    assert res.status_code == 200, res.text
    assert all(m["client_id"] == str(msg_client) for m in res.json())

    res2 = await auth_client.get("/api/messages", params={"status_filter": "draft"})
    assert res2.status_code == 200, res2.text
    assert all(m["status"] == "draft" for m in res2.json())


async def test_update_message_edit_body(auth_client, msg_client):
    created = await auth_client.post("/api/messages", json={"client_id": str(msg_client), "body": "Original"})
    msg_id = created.json()["id"]
    res = await auth_client.patch(f"/api/messages/{msg_id}", json={"body": "Edited body"})
    assert res.status_code == 200, res.text
    assert res.json()["body"] == "Edited body"
    assert res.json()["status"] == "draft"


async def test_update_message_mark_sent_writes_timeline_and_sender(auth_client, msg_client, seed, session_factory):
    created = await auth_client.post("/api/messages", json={
        "client_id": str(msg_client), "channel": "whatsapp", "trigger": "payment_reminder", "body": "Pay up",
    })
    msg_id = created.json()["id"]
    res = await auth_client.patch(f"/api/messages/{msg_id}", json={"status": "sent"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "sent"
    assert body["sent_at"] is not None
    assert body["sent_by"] == str(seed["user_id"])

    from app.models.timeline import TimelineEntry
    from sqlmodel import select
    async with session_factory() as s:
        rows = (await s.execute(select(TimelineEntry).where(TimelineEntry.client_id == msg_client))).scalars().all()
        assert any("sent to client" in r.summary for r in rows)


async def test_update_missing_message_404(auth_client):
    res = await auth_client.patch(f"/api/messages/{uuid.uuid4()}", json={"body": "Nope"})
    assert res.status_code == 404


async def test_update_other_firm_message_404(auth_client, other_firm_message):
    res = await auth_client.patch(f"/api/messages/{other_firm_message}", json={"body": "Hijacked"})
    assert res.status_code == 404


async def test_ai_draft_message_creates_draft_for_review(auth_client, msg_client, ai_on):
    fake_draft = {"subject": "Your GST filing is done", "body": "Hi, we've filed your GSTR-3B for April."}
    with patch("app.ai.message_drafter.draft_client_message", new=AsyncMock(return_value=fake_draft)):
        res = await auth_client.post("/api/messages/draft", json={
            "client_id": str(msg_client), "trigger": "work_done", "channel": "email",
            "context": "GSTR-3B filed for April, total tax 12400",
        })
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["ai_generated"] is True
    assert body["status"] == "draft"
    assert body["subject"] == "Your GST filing is done"
    assert body["sent_at"] is None


async def test_ai_draft_message_unknown_client_404(auth_client, ai_on):
    fake_draft = {"subject": "x", "body": "y"}
    with patch("app.ai.message_drafter.draft_client_message", new=AsyncMock(return_value=fake_draft)):
        res = await auth_client.post("/api/messages/draft", json={
            "client_id": str(uuid.uuid4()), "trigger": "custom", "context": "n/a",
        })
    assert res.status_code == 404


async def test_messages_require_auth(client, msg_client):
    res = await client.get("/api/messages")
    assert res.status_code in (401, 403)
