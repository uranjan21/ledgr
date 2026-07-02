"""Client notes — list/create, each create auto-appends a timeline entry."""
import uuid

import pytest_asyncio
from sqlmodel import select

from app.models.client import Client
from app.models.timeline import TimelineEntry


@pytest_asyncio.fixture
async def notes_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Notes Co", client_type="proprietorship"))
        await s.commit()
    return cid


async def test_create_note_and_list(auth_client, notes_client):
    res = await auth_client.post("/api/notes", json={"client_id": str(notes_client), "body": "Called client re: docs"})
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["body"] == "Called client re: docs"
    assert body["client_id"] == str(notes_client)

    listing = await auth_client.get("/api/notes", params={"client_id": str(notes_client)})
    assert listing.status_code == 200, listing.text
    notes = listing.json()
    assert len(notes) == 1
    assert notes[0]["id"] == body["id"]


async def test_create_note_appends_timeline_entry(auth_client, seed, notes_client, session_factory):
    res = await auth_client.post("/api/notes", json={"client_id": str(notes_client), "body": "A" * 100})
    assert res.status_code == 201, res.text
    note_id = res.json()["id"]

    async with session_factory() as s:
        entries = (await s.execute(
            select(TimelineEntry).where(TimelineEntry.client_id == notes_client, TimelineEntry.entry_type == "note")
        )).scalars().all()
        assert len(entries) == 1
        assert str(entries[0].ref_id) == note_id
        # Summary is truncated to 80 chars + ellipsis for long bodies.
        assert entries[0].summary.startswith("Note added: " + "A" * 80)
        assert entries[0].summary.endswith("...")


async def test_create_note_missing_client_404(auth_client):
    res = await auth_client.post("/api/notes", json={"client_id": str(uuid.uuid4()), "body": "orphan note"})
    assert res.status_code == 404


async def test_notes_tenant_isolated(auth_client, session_factory):
    """A note belonging to another firm's client must not be listed."""
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    from app.models.firm import Firm
    from app.models.note import Note

    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="individual"))
        s.add(Note(firm_id=other_firm_id, client_id=other_client_id, body="Secret note"))
        await s.commit()

    res = await auth_client.get("/api/notes", params={"client_id": str(other_client_id)})
    assert res.status_code == 200, res.text
    assert res.json() == []
