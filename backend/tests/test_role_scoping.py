"""Role scoping: what a staff account may read through the API, not just the UI.

The interface already rendered a separate staff dashboard and filtered tasks
client-side, so these restrictions looked present while the API handed every
role the same payload. A staff account with a token could read the firm's task
board, its revenue and its whole fee book. These tests pin the server-side
behaviour so the restriction cannot quietly revert to being cosmetic.
"""
import uuid

import pytest_asyncio

from app.core.security import hash_password
from app.models.client import Client
from app.models.invoice import Invoice
from app.models.task import Task
from app.models.user import User


@pytest_asyncio.fixture
async def firm_with_roles(client, session_factory, seed):
    """A staff and a maintainer token, plus tasks split between staff and owner."""
    firm_id = seed["firm_id"]
    owner_id = seed["user_id"]
    staff_id, maint_id = uuid.uuid4(), uuid.uuid4()
    client_id = uuid.uuid4()

    async with session_factory() as s:
        s.add(User(id=staff_id, firm_id=firm_id, name="Scoped Staff",
                   email="scoped-staff@test.ledgr.in", role="staff",
                   password_hash=hash_password("staff1234")))
        s.add(User(id=maint_id, firm_id=firm_id, name="Scoped Maintainer",
                   email="scoped-maint@test.ledgr.in", role="maintainer",
                   password_hash=hash_password("maint1234")))
        s.add(Client(id=client_id, firm_id=firm_id, name="Fee Paying Co",
                     client_type="pvt_ltd", billing_amount=25000,
                     billing_frequency="monthly"))
        # Two tasks for the staff member (one primary, one secondary assignee),
        # two that are nothing to do with them.
        s.add(Task(firm_id=firm_id, title="Mine — primary", status="todo",
                   assignee_id=staff_id, assignee_ids=[str(staff_id)]))
        s.add(Task(firm_id=firm_id, title="Mine — secondary", status="todo",
                   assignee_id=owner_id, assignee_ids=[str(owner_id), str(staff_id)]))
        s.add(Task(firm_id=firm_id, title="Not mine 1", status="todo",
                   assignee_id=owner_id, assignee_ids=[str(owner_id)]))
        s.add(Task(firm_id=firm_id, title="Not mine 2", status="todo",
                   assignee_id=owner_id, assignee_ids=[str(owner_id)]))
        s.add(Invoice(firm_id=firm_id, client_id=client_id, number="INV-SCOPE-1",
                      line_items=[], subtotal=10000, gst_amount=1800, total=11800,
                      status="sent"))
        await s.commit()

    async def token(email, password):
        res = await client.post("/api/auth/login", json={"email": email, "password": password})
        return res.json()["access_token"]

    return {
        "staff": {"Authorization": f"Bearer {await token('scoped-staff@test.ledgr.in', 'staff1234')}"},
        "maintainer": {"Authorization": f"Bearer {await token('scoped-maint@test.ledgr.in', 'maint1234')}"},
        "client_id": client_id,
    }


# ── Tasks ────────────────────────────────────────────────────────────────────

async def test_staff_task_list_is_limited_to_their_own(client, auth_client, firm_with_roles):
    """Staff are documented as seeing "only their assigned tasks"."""
    everyone = await auth_client.get("/api/tasks")
    mine = await client.get("/api/tasks", headers=firm_with_roles["staff"])

    assert everyone.status_code == 200 and mine.status_code == 200
    titles = {t["title"] for t in mine.json()}
    assert titles == {"Mine — primary", "Mine — secondary"}, titles
    assert len(everyone.json()) > len(mine.json())


async def test_staff_task_scope_covers_secondary_assignees(client, firm_with_roles):
    """A task where the user is one of several assignees is still theirs.

    Matching only the primary `assignee_id` column would hide shared work.
    """
    res = await client.get("/api/tasks", headers=firm_with_roles["staff"])
    assert "Mine — secondary" in {t["title"] for t in res.json()}


async def test_maintainer_still_sees_the_whole_board(client, auth_client, firm_with_roles):
    owner = await auth_client.get("/api/tasks")
    maint = await client.get("/api/tasks", headers=firm_with_roles["maintainer"])
    assert len(maint.json()) == len(owner.json())


# ── Dashboard ────────────────────────────────────────────────────────────────

async def test_dashboard_hides_firm_money_from_staff(client, auth_client, firm_with_roles):
    owner = (await auth_client.get("/api/dashboard")).json()["stats"]
    staff = (await client.get("/api/dashboard", headers=firm_with_roles["staff"])).json()["stats"]

    assert owner["unpaid_invoices_count"] > 0, "fixture should leave an unpaid invoice"
    assert staff["unpaid_invoices_count"] == 0
    assert staff["unpaid_invoices_amount"] == 0
    assert staff["revenue_billed_this_month"] == 0
    assert staff["total_billed"] == 0
    assert staff["total_collected"] == 0


async def test_dashboard_task_counts_are_scoped_for_staff(client, auth_client, firm_with_roles):
    owner = (await auth_client.get("/api/dashboard")).json()
    staff = (await client.get("/api/dashboard", headers=firm_with_roles["staff"])).json()
    assert staff != owner, "staff must not receive the owner's payload verbatim"


async def test_dashboard_still_whole_firm_for_maintainer(client, auth_client, firm_with_roles):
    owner = (await auth_client.get("/api/dashboard")).json()["stats"]
    maint = (await client.get("/api/dashboard", headers=firm_with_roles["maintainer"])).json()["stats"]
    assert maint["unpaid_invoices_count"] == owner["unpaid_invoices_count"]


# ── Client fees ──────────────────────────────────────────────────────────────

async def test_client_fees_are_hidden_from_staff(client, auth_client, firm_with_roles):
    """Writing a retainer is already owner-only; reading it was not."""
    owner = await auth_client.get("/api/clients")
    staff = await client.get("/api/clients", headers=firm_with_roles["staff"])

    assert any(c.get("billing_amount") for c in owner.json())
    assert not any(c.get("billing_amount") for c in staff.json())
    assert not any(c.get("billing_frequency") for c in staff.json())


async def test_staff_can_still_see_the_clients_themselves(client, firm_with_roles):
    """Only the fee is withheld — staff still need client names to do their work."""
    res = await client.get("/api/clients", headers=firm_with_roles["staff"])
    assert res.status_code == 200
    assert any(c["name"] == "Fee Paying Co" for c in res.json())


async def test_single_client_read_also_hides_the_fee(client, firm_with_roles):
    cid = firm_with_roles["client_id"]
    res = await client.get(f"/api/clients/{cid}", headers=firm_with_roles["staff"])
    assert res.status_code == 200
    assert res.json()["billing_amount"] is None


async def test_maintainer_keeps_fee_visibility(client, firm_with_roles):
    res = await client.get("/api/clients", headers=firm_with_roles["maintainer"])
    assert any(c.get("billing_amount") for c in res.json())
