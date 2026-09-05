"""Client credentials: encrypted-at-rest portal logins, reveal as a separate action."""
import uuid

import pytest_asyncio

from app.core.crypto import encrypt_secret
from app.models.client import Client
from app.models.client_credential import ClientCredential
from app.models.firm import Firm


@pytest_asyncio.fixture
async def cred_client(session_factory, seed):
    cid = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=cid, firm_id=seed["firm_id"], name="Credential Co", client_type="proprietorship"))
        await s.commit()
    return cid


@pytest_asyncio.fixture
async def other_firm_client_and_cred(session_factory):
    """A client + credential belonging to a totally different firm."""
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    other_cred_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="individual"))
        s.add(ClientCredential(
            id=other_cred_id, firm_id=other_firm_id, client_id=other_client_id,
            label="GST Portal", username="otheruser", password_encrypted=encrypt_secret("otherpass"),
        ))
        await s.commit()
    return other_client_id, other_cred_id


async def test_create_credential(auth_client, cred_client):
    res = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={
        "label": "GST Portal", "username": "gstuser1", "password": "supersecret1", "notes": "primary login",
    })
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["label"] == "GST Portal"
    assert body["username"] == "gstuser1"
    assert body["has_password"] is True
    assert body["notes"] == "primary login"
    # Encrypted field must never appear in plaintext in the response.
    assert "password" not in body
    assert "password_encrypted" not in body


async def test_create_credential_without_password(auth_client, cred_client):
    res = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={"label": "MCA"})
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["has_password"] is False


async def test_create_credential_missing_client_404(auth_client):
    res = await auth_client.post(f"/api/clients/{uuid.uuid4()}/credentials", json={"label": "TRACES"})
    assert res.status_code == 404


async def test_list_credentials_never_leaks_plaintext_password(auth_client, cred_client):
    await auth_client.post(f"/api/clients/{cred_client}/credentials", json={
        "label": "Income Tax e-Filing", "username": "efileuser", "password": "myplaintextpassword",
    })
    res = await auth_client.get(f"/api/clients/{cred_client}/credentials")
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body) == 1
    assert body[0]["has_password"] is True
    text_dump = res.text
    assert "myplaintextpassword" not in text_dump


async def test_list_credentials_missing_client_404(auth_client):
    res = await auth_client.get(f"/api/clients/{uuid.uuid4()}/credentials")
    assert res.status_code == 404


async def test_update_credential_rotates_password(auth_client, cred_client):
    create_res = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={
        "label": "GST Portal", "username": "olduser", "password": "oldpass123",
    })
    cred_id = create_res.json()["id"]

    res = await auth_client.patch(f"/api/client-credentials/{cred_id}", json={
        "username": "newuser", "password": "newpass456",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["username"] == "newuser"
    assert body["has_password"] is True
    assert "newpass456" not in res.text


async def test_update_credential_clear_password(auth_client, cred_client):
    create_res = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={
        "label": "MCA", "password": "willbecleared",
    })
    cred_id = create_res.json()["id"]

    res = await auth_client.patch(f"/api/client-credentials/{cred_id}", json={"password": None})
    assert res.status_code == 200, res.text
    assert res.json()["has_password"] is False


async def test_update_missing_credential_404(auth_client):
    res = await auth_client.patch(f"/api/client-credentials/{uuid.uuid4()}", json={"label": "Updated"})
    assert res.status_code == 404


async def test_reveal_credential_returns_decrypted_password(auth_client, cred_client):
    create_res = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={
        "label": "GST Portal", "username": "revealuser", "password": "thesecretpassword",
    })
    cred_id = create_res.json()["id"]

    # Listing must not include the plaintext password.
    list_res = await auth_client.get(f"/api/clients/{cred_client}/credentials")
    assert "thesecretpassword" not in list_res.text

    # Reveal is a separate, deliberate action that does decrypt it.
    reveal_res = await auth_client.post(f"/api/client-credentials/{cred_id}/reveal")
    assert reveal_res.status_code == 200, reveal_res.text
    assert reveal_res.json()["password"] == "thesecretpassword"


async def test_reveal_credential_with_no_password_returns_none(auth_client, cred_client):
    create_res = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={"label": "TRACES"})
    cred_id = create_res.json()["id"]

    res = await auth_client.post(f"/api/client-credentials/{cred_id}/reveal")
    assert res.status_code == 200, res.text
    assert res.json()["password"] is None


async def test_reveal_missing_credential_404(auth_client):
    res = await auth_client.post(f"/api/client-credentials/{uuid.uuid4()}/reveal")
    assert res.status_code == 404


async def test_delete_credential(auth_client, cred_client):
    create_res = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={"label": "Delete Me"})
    cred_id = create_res.json()["id"]

    res = await auth_client.delete(f"/api/client-credentials/{cred_id}")
    assert res.status_code == 204

    lst = (await auth_client.get(f"/api/clients/{cred_client}/credentials")).json()
    assert cred_id not in [c["id"] for c in lst]


async def test_delete_missing_credential_404(auth_client):
    res = await auth_client.delete(f"/api/client-credentials/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_cross_firm_client_credentials_not_reachable(auth_client, other_firm_client_and_cred):
    """A client (and its credentials) from a different firm must 404, not leak data."""
    other_client_id, other_cred_id = other_firm_client_and_cred

    res = await auth_client.get(f"/api/clients/{other_client_id}/credentials")
    assert res.status_code == 404

    res = await auth_client.post(f"/api/clients/{other_client_id}/credentials", json={"label": "Hack"})
    assert res.status_code == 404

    res = await auth_client.patch(f"/api/client-credentials/{other_cred_id}", json={"label": "Hacked"})
    assert res.status_code == 404

    res = await auth_client.post(f"/api/client-credentials/{other_cred_id}/reveal")
    assert res.status_code == 404

    res = await auth_client.delete(f"/api/client-credentials/{other_cred_id}")
    assert res.status_code == 404


# ── Reveal: role gate + audit trail ──────────────────────────────────────────

@pytest_asyncio.fixture
async def staff_token(client, session_factory, seed):
    """Bearer token for a staff-role user in the same firm.

    Returns the token rather than a configured client: `auth_client` and this
    fixture share one httpx instance, so mutating its headers here would be
    overwritten by whichever fixture resolves last.
    """
    from app.core.security import hash_password
    from app.models.user import User

    uid = uuid.uuid4()
    async with session_factory() as s:
        s.add(User(id=uid, firm_id=seed["firm_id"], name="Staffer",
                   email="staff-cred@test.ledgr.in", role="staff",
                   password_hash=hash_password("staff1234")))
        await s.commit()
    res = await client.post("/api/auth/login",
                            json={"email": "staff-cred@test.ledgr.in", "password": "staff1234"})
    return res.json()["access_token"]


async def test_reveal_is_denied_to_staff(auth_client, cred_client, staff_token):
    """Staff must not be able to decrypt a client's government-portal password."""
    created = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={
        "label": "Income Tax e-Filing", "username": "u", "password": "portal-secret",
    })
    cred_id = created.json()["id"]

    res = await auth_client.post(
        f"/api/client-credentials/{cred_id}/reveal",
        headers={"Authorization": f"Bearer {staff_token}"},
    )
    assert res.status_code == 403, res.text


async def test_reveal_writes_an_audit_entry(auth_client, cred_client, session_factory, seed):
    """A firm must be able to answer 'who read this credential, and when'."""
    from sqlmodel import select

    from app.models.audit_log import AuditLog

    created = await auth_client.post(f"/api/clients/{cred_client}/credentials", json={
        "label": "TRACES", "username": "u", "password": "portal-secret",
    })
    cred_id = created.json()["id"]

    res = await auth_client.post(f"/api/client-credentials/{cred_id}/reveal")
    assert res.status_code == 200, res.text
    assert res.json()["password"] == "portal-secret"

    async with session_factory() as s:
        rows = (await s.execute(
            select(AuditLog).where(AuditLog.action == "credential_revealed")
        )).scalars().all()

    assert len(rows) == 1
    entry = rows[0]
    assert entry.firm_id == seed["firm_id"]
    assert entry.actor_user_id == seed["user_id"]
    assert str(entry.target_id) == cred_id
    assert entry.detail["label"] == "TRACES"
    # The secret itself must never be written to the audit log.
    assert "portal-secret" not in str(entry.detail)
