"""
Pytest fixtures for Ledgr backend tests.

Spins up an in-memory SQLite database (shared across connections via StaticPool),
creates all tables, seeds a firm + owner user, and overrides the app's
get_session dependency so requests hit the test DB instead of the real one.
"""
import os
import uuid

# Disable the auth rate limiter for the test suite (many logins in one process).
# Must be set before app/config import so RateLimiter picks it up.
os.environ.setdefault("AUTH_RATE_LIMIT_PER_MIN", "100000")

# Run the suite against defaults only — never the developer's backend/.env.
# Must be set before app.core.config is imported (Settings is instantiated at
# module import). Without this, real Meta/Anthropic credentials leak in: tests
# asserting the "not configured" fallback fail, and the Embedded Signup test
# made a live HTTP call to graph.facebook.com using real app credentials.
os.environ["LEDGR_IGNORE_DOTENV"] = "1"

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel

from app.core.database import get_session
from app.core.security import hash_password
from app.main import app

# Import every model so SQLModel.metadata is fully populated before create_all.
from app.models import (  # noqa: F401
    firm, user, client, compliance, task, project,
    document, invoice, timeline, note, audit_log, ai_interaction, salary, client_message,
    gst_filing, recurring_billing, communication_log, reminder_template, cycle_document_link,
    office, task_template, automation_rule, reminder_config, whatsapp,
)
from app.core.config import settings
from app.models.firm import Firm
from app.models.user import User

TEST_EMAIL = "owner@test.ledgr.in"
TEST_PASSWORD = "test1234"


@pytest.fixture(autouse=True)
def _reset_claude_client_singleton():
    """`app.ai.claude_client` caches its Anthropic client in a module-level
    singleton for the life of the process. If any test ever monkeypatches
    ANTHROPIC_API_KEY to a truthy value to exercise the "configured" path,
    that cached client would otherwise leak into every later test in the
    same process, including ones that expect the "no key configured" error."""
    import app.ai.claude_client as claude_client
    claude_client._client = None
    yield
    claude_client._client = None


@pytest.fixture
def ai_on(monkeypatch):
    """Switch the AI feature flag on for one test.

    AI ships off (`AI_ENABLED=false`), so every AI route answers 503
    "coming soon" before it validates anything. The tests that cover a route's
    own contract — its 400s, its 404s, its tenant scoping, its behaviour with
    no API key — need the feature on to reach that code at all. Those paths
    still matter: they are what the route does the day the flag flips.

    Tests that cover the flag itself live in tests/test_features.py and must
    NOT use this fixture.
    """
    monkeypatch.setattr(settings, "AI_ENABLED", True)
    return settings


@pytest.fixture(autouse=True)
def _isolate_blob_storage(tmp_path, monkeypatch):
    """Redirect uploaded-file storage into a per-test temp dir.

    Upload tests otherwise write real files into `backend/storage/` and leave
    them there — which is how three client documents ended up committed to git.
    """
    from app.core import storage

    root = (tmp_path / "storage").resolve()
    root.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(storage, "STORAGE_ROOT", root)


@pytest_asyncio.fixture
async def engine():
    eng = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with eng.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
    yield eng
    await eng.dispose()


@pytest_asyncio.fixture
async def session_factory(engine):
    return sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


@pytest_asyncio.fixture
async def seed(session_factory):
    """Seed one firm + owner user; return their ids/credentials."""
    firm_id = uuid.uuid4()
    user_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Firm(id=firm_id, name="Test & Co", ca_name="CA Test Owner"))
        s.add(User(
            id=user_id, firm_id=firm_id, name="CA Test Owner",
            email=TEST_EMAIL, role="owner", password_hash=hash_password(TEST_PASSWORD),
        ))
        await s.commit()
    return {"firm_id": firm_id, "user_id": user_id, "email": TEST_EMAIL, "password": TEST_PASSWORD}


@pytest_asyncio.fixture
async def client(session_factory, seed):
    """HTTP client wired to the test DB via dependency override."""
    async def _override_get_session():
        async with session_factory() as s:
            yield s

    app.dependency_overrides[get_session] = _override_get_session
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


@pytest_asyncio.fixture
async def auth_client(client, seed):
    """Client with a valid bearer token from a real login round-trip."""
    res = await client.post("/api/auth/login", json={"email": seed["email"], "password": seed["password"]})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client
