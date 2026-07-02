"""Communication log for GST filing cycles — create/list/mark-response."""
import uuid

import pytest_asyncio

from app.models.client import Client
from app.models.communication_log import CommunicationLog
from app.models.gst_filing import GSTFilingCycle


@pytest_asyncio.fixture
async def cycle(session_factory, seed):
    firm_id = seed["firm_id"]
    client_id = uuid.uuid4()
    cycle_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=firm_id, name="Comm Co", client_type="company"))
        s.add(GSTFilingCycle(
            id=cycle_id, firm_id=firm_id, client_id=client_id, period="2026-06",
            frequency="monthly", return_type="GSTR-3B",
        ))
        await s.commit()
    return cycle_id, client_id


async def test_create_communication_log(auth_client, cycle):
    cycle_id, client_id = cycle
    res = await auth_client.post("/api/communication-logs", json={
        "cycle_id": str(cycle_id), "client_id": str(client_id),
        "channel": "whatsapp", "message_body": "Please share your bank statement.",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["channel"] == "whatsapp"
    assert body["client_id"] == str(client_id)
    assert body["response_received"] is False


async def test_create_log_derives_client_from_cycle_not_caller(auth_client, cycle, session_factory):
    """client_id in the body is untrusted — the log must use the cycle's real client_id."""
    cycle_id, real_client_id = cycle
    other_client_id = uuid.uuid4()

    res = await auth_client.post("/api/communication-logs", json={
        "cycle_id": str(cycle_id), "client_id": str(other_client_id),
        "channel": "email", "message_body": "spoofed client id",
    })
    assert res.status_code == 200, res.text
    assert res.json()["client_id"] == str(real_client_id)


async def test_create_log_missing_cycle_404(auth_client):
    res = await auth_client.post("/api/communication-logs", json={
        "cycle_id": str(uuid.uuid4()), "client_id": str(uuid.uuid4()),
        "channel": "sms", "message_body": "hi",
    })
    assert res.status_code == 404


async def test_list_cycle_communications(auth_client, cycle):
    cycle_id, client_id = cycle
    await auth_client.post("/api/communication-logs", json={
        "cycle_id": str(cycle_id), "client_id": str(client_id), "channel": "whatsapp", "message_body": "msg 1",
    })
    await auth_client.post("/api/communication-logs", json={
        "cycle_id": str(cycle_id), "client_id": str(client_id), "channel": "email", "message_body": "msg 2",
    })

    res = await auth_client.get(f"/api/communication-logs/{cycle_id}")
    assert res.status_code == 200, res.text
    assert len(res.json()) == 2


async def test_list_communications_missing_cycle_404(auth_client):
    res = await auth_client.get(f"/api/communication-logs/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_mark_response_received(auth_client, cycle):
    cycle_id, client_id = cycle
    created = await auth_client.post("/api/communication-logs", json={
        "cycle_id": str(cycle_id), "client_id": str(client_id), "channel": "whatsapp", "message_body": "please respond",
    })
    log_id = created.json()["id"]

    res = await auth_client.patch(f"/api/communication-logs/{log_id}", json={
        "response_received": True, "response_content": "Sent the docs",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["response_received"] is True


async def test_mark_response_missing_log_404(auth_client):
    res = await auth_client.patch(f"/api/communication-logs/{uuid.uuid4()}", json={"response_received": True})
    assert res.status_code == 404


async def test_communication_log_tenant_isolated(auth_client, session_factory):
    """A cycle (and its log) belonging to another firm must 404, not be readable."""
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

    res = await auth_client.get(f"/api/communication-logs/{other_cycle_id}")
    assert res.status_code == 404

    res2 = await auth_client.post("/api/communication-logs", json={
        "cycle_id": str(other_cycle_id), "client_id": str(other_client_id),
        "channel": "whatsapp", "message_body": "cross-tenant attempt",
    })
    assert res2.status_code == 404
