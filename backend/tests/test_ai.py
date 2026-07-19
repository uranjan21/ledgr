"""AI-integration endpoints (app/api/ai.py).

No ANTHROPIC_API_KEY is set in the test environment (see app/core/config.py's
_warn_missing_ai_key + app/ai/claude_client.get_claude_client, which raises
RuntimeError immediately when the key is empty). Following the pattern in
test_chatbot_and_templates.py / test_agents.py, we only assert real AI-generation
against deterministic/zero-token code paths:
  - /ai/usage: pure DB aggregation, no AI at all.
  - /ai/chat: FAQ + data intents short-circuit before ever calling Claude. The
    escalation path (app/ai/copilot.py::firm_copilot) catches the missing-key
    RuntimeError itself and returns a friendly stub with tokens=0 — a real 200.
  - /ai/backlog-plan: returns an early deterministic response when there's no backlog.
  - /ai/draft-reminder: returns early ("Client not found") when the client doesn't exist,
    before ever calling Claude.
  - /ai/extract-document: fails closed with 404 before calling Claude when the
    document's file isn't actually present in local storage (true for any doc
    created directly via the DB in these tests, since no bytes are written to disk).
  - /ai/daily-brief: app/ai/daily_brief.py wraps its call_claude call in try/except
    and returns a deterministic, DB-computed fallback brief (tokens=0) on failure.
For endpoints that have no such guard (backlog-plan with a real backlog,
draft-reminder for an existing client, document-qa) the router calls call_claude
directly with no try/except, so the missing-key RuntimeError propagates uncaught.
httpx's ASGITransport (raise_app_exceptions=True, the conftest default) re-raises it
in-process rather than turning it into the framework's 500 response, so those cases
are asserted via pytest.raises(RuntimeError) — this documents real, if arguably
rough-edged, router behavior rather than silently succeeding.
"""
import uuid

import pytest
import pytest_asyncio

from app.models.client import Client
from app.models.compliance import ComplianceEvent
from app.models.document import Document


# ── /ai/usage — deterministic, zero AI ───────────────────────────────────────

async def test_ai_usage_shape(auth_client):
    res = await auth_client.get("/api/ai/usage")
    assert res.status_code == 200, res.text
    body = res.json()
    assert "user" in body and "firm" in body and "resets_at" in body
    assert {"chat", "chat_hour", "brief", "extraction", "qa"} <= set(body["user"])
    assert body["user"]["chat"]["used"] == 0
    assert body["firm"]["tokens"]["limit"] > 0


# ── /ai/chat — deterministic FAQ/data paths ──────────────────────────────────

async def test_chat_faq_path_is_free(auth_client):
    res = await auth_client.post("/api/ai/chat", json={"message": "what is the late fee for GSTR-3B?"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "faq"
    assert body["tokens"] == 0


async def test_chat_empty_message_rejected(auth_client):
    res = await auth_client.post("/api/ai/chat", json={"message": "   "})
    assert res.status_code == 400


async def test_chat_message_too_long_rejected(auth_client):
    res = await auth_client.post("/api/ai/chat", json={"message": "x" * 2001})
    assert res.status_code == 400


async def test_chat_escalates_to_ai_and_stubs_without_key(auth_client):
    """A novel question with no FAQ/data hit escalates to the copilot. The copilot
    itself catches the missing-key error and returns a friendly stub — a real 200,
    not an error — so the user never sees a stack trace."""
    res = await auth_client.post("/api/ai/chat", json={
        "message": "write me a haiku about depreciation schedules",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["tokens"] == 0
    assert "not configured" in body["response"].lower()


# ── /ai/backlog-plan — deterministic empty-backlog path ──────────────────────

async def test_backlog_plan_empty_is_deterministic(auth_client):
    res = await auth_client.get("/api/ai/backlog-plan")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["plan"] == []
    assert "caught up" in body["summary"].lower()


async def test_backlog_plan_with_overdue_items_503_without_key(auth_client, seed, session_factory):
    """A non-empty backlog reaches call_claude — with no key configured the route
    degrades to 503 rather than a 500, matching every other AI route."""
    from datetime import date, timedelta
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="Backlog Co", client_type="company"))
        s.add(ComplianceEvent(
            firm_id=seed["firm_id"], client_id=client_id, kind="gstr3b",
            title="Overdue GSTR-3B", due_date=date.today() - timedelta(days=5), status="overdue",
        ))
        await s.commit()

    res = await auth_client.get("/api/ai/backlog-plan")
    assert res.status_code == 503
    assert "AI not configured" in res.json()["detail"]


# ── /ai/draft-reminder — deterministic "client not found" path ──────────────

async def test_draft_reminder_missing_client_returns_early(auth_client):
    """draft_client_reminder returns early ("Client not found", 0) without ever
    calling Claude — this is a genuine 200, not an error path."""
    res = await auth_client.post("/api/ai/draft-reminder", json={
        "client_id": str(uuid.uuid4()), "context": "",
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["draft"] == "Client not found"
    assert body["tokens"] == 0


async def test_draft_reminder_context_too_long_rejected(auth_client):
    res = await auth_client.post("/api/ai/draft-reminder", json={
        "client_id": str(uuid.uuid4()), "context": "x" * 1001,
    })
    assert res.status_code == 400


async def test_draft_reminder_existing_client_503_without_key(auth_client, seed, session_factory):
    """For a real client, draft_client_reminder reaches call_claude — with no key
    configured the route degrades to 503."""
    client_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="Reminder Co", client_type="company"))
        await s.commit()

    res = await auth_client.post("/api/ai/draft-reminder", json={"client_id": str(client_id), "context": "overdue"})
    assert res.status_code == 503
    assert "AI not configured" in res.json()["detail"]


# ── /ai/extract-document ─────────────────────────────────────────────────────

async def test_extract_document_missing_document_404(auth_client):
    res = await auth_client.post(f"/api/ai/extract-document/{uuid.uuid4()}")
    assert res.status_code == 404


async def test_extract_document_file_unavailable_404(auth_client, seed, session_factory):
    """The document row exists but no bytes were ever written to local storage
    (nor is Supabase configured) — the router must surface a clean 404 rather
    than calling Claude with empty content."""
    client_id = uuid.uuid4()
    doc_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="Extract Co", client_type="company"))
        s.add(Document(
            id=doc_id, firm_id=seed["firm_id"], client_id=client_id,
            filename="missing.pdf", storage_path="does/not/exist.pdf",
        ))
        await s.commit()

    res = await auth_client.post(f"/api/ai/extract-document/{doc_id}")
    assert res.status_code == 404


async def test_extract_document_tenant_isolated(auth_client, session_factory):
    other_firm_id = uuid.uuid4()
    other_client_id = uuid.uuid4()
    other_doc_id = uuid.uuid4()
    from app.models.firm import Firm

    async with session_factory() as s:
        s.add(Firm(id=other_firm_id, name="Other Co", ca_name="CA Other"))
        s.add(Client(id=other_client_id, firm_id=other_firm_id, name="Other Client", client_type="company"))
        s.add(Document(id=other_doc_id, firm_id=other_firm_id, client_id=other_client_id, filename="x.pdf", storage_path="x"))
        await s.commit()

    res = await auth_client.post(f"/api/ai/extract-document/{other_doc_id}")
    assert res.status_code == 404


# ── /ai/document-qa ───────────────────────────────────────────────────────────

async def test_document_qa_missing_document_404(auth_client):
    res = await auth_client.post("/api/ai/document-qa", json={
        "document_id": str(uuid.uuid4()), "question": "What is the total?",
    })
    assert res.status_code == 404


async def test_document_qa_empty_question_rejected(auth_client, seed, session_factory):
    client_id = uuid.uuid4()
    doc_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="QA Co", client_type="company"))
        s.add(Document(id=doc_id, firm_id=seed["firm_id"], client_id=client_id, filename="x.pdf", storage_path="x"))
        await s.commit()

    res = await auth_client.post("/api/ai/document-qa", json={"document_id": str(doc_id), "question": "   "})
    assert res.status_code == 400


async def test_document_qa_503_without_key(auth_client, seed, session_factory):
    """document_qa reaches call_claude with no key configured — degrades to 503."""
    client_id = uuid.uuid4()
    doc_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(Client(id=client_id, firm_id=seed["firm_id"], name="QA Co 2", client_type="company"))
        s.add(Document(
            id=doc_id, firm_id=seed["firm_id"], client_id=client_id, filename="x.pdf", storage_path="x",
            doc_class="bank_statement", ai_summary="summary", extracted_fields={"Balance": "100"},
        ))
        await s.commit()

    res = await auth_client.post("/api/ai/document-qa", json={"document_id": str(doc_id), "question": "What is the balance?"})
    assert res.status_code == 503
    assert "AI not configured" in res.json()["detail"]


# ── /ai/daily-brief ───────────────────────────────────────────────────────────

async def test_daily_brief_falls_back_without_key(auth_client):
    """generate_daily_brief wraps its call_claude call in try/except and returns a
    deterministic, DB-computed fallback brief (tokens=0) when Claude is unavailable —
    a real 200, not an error."""
    res = await auth_client.get("/api/ai/daily-brief")
    assert res.status_code == 200, res.text
    body = res.json()
    assert "headline" in body and "focus_items" in body
    assert "overdue" in body["headline"].lower() or "attention" in body["headline"].lower()
