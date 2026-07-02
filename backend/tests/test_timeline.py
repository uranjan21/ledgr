"""Per-client timeline feed — read-only, firm+client scoped."""
import uuid

import pytest_asyncio

from app.models.client import Client
from app.models.timeline import TimelineEntry


@pytest_asyncio.fixture
async def tl_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Timeline Co", client_type="proprietorship"))
        await s.commit()
    return cid


async def test_get_timeline_returns_entries_newest_first(auth_client, seed, tl_client, session_factory):
    async with session_factory() as s:
        s.add(TimelineEntry(firm_id=seed["firm_id"], client_id=tl_client, entry_type="note", summary="First"))
        s.add(TimelineEntry(firm_id=seed["firm_id"], client_id=tl_client, entry_type="note", summary="Second"))
        await s.commit()

    res = await auth_client.get("/api/timeline", params={"client_id": str(tl_client)})
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body) == 2
    assert body[0]["summary"] == "Second"  # most recently created first
    assert body[1]["summary"] == "First"


async def test_get_timeline_empty_for_unknown_client(auth_client):
    res = await auth_client.get("/api/timeline", params={"client_id": str(uuid.uuid4())})
    assert res.status_code == 200, res.text
    assert res.json() == []


async def test_get_timeline_missing_client_id_422(auth_client):
    res = await auth_client.get("/api/timeline")
    assert res.status_code == 422


async def test_get_timeline_tenant_isolated(auth_client, session_factory):
    """A timeline entry belonging to another firm's client must not surface."""
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    from app.models.firm import Firm

    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="individual"))
        s.add(TimelineEntry(firm_id=other_firm_id, client_id=other_client_id, entry_type="note", summary="Secret"))
        await s.commit()

    res = await auth_client.get("/api/timeline", params={"client_id": str(other_client_id)})
    assert res.status_code == 200, res.text
    assert res.json() == []
