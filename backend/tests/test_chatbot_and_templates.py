"""Deterministic chatbot router + template engine — no AI tokens spent."""
import pytest

from app.services.templates import build_context, render_template


# ── Template rendering (pure, no DB) ─────────────────────────────────────────

def test_render_fills_placeholders():
    ctx = {"client_name": "Acme Ltd", "period": "May 2026", "firm_name": "Test & Co",
           "return_type": "GSTR-3B", "frequency": "monthly", "amount": "₹5,000",
           "due_date": "20 Jun 2026", "ca_name": "CA Test"}
    out = render_template("Hi {client_name}, your {return_type} for {period} is due {due_date}.", ctx)
    assert out == "Hi Acme Ltd, your GSTR-3B for May 2026 is due 20 Jun 2026."


def test_render_strips_unknown_tokens_and_double_spaces():
    out = render_template("Your {frequency} {return_type} filing", {"frequency": "", "return_type": "GST return"})
    # empty {frequency} must not leave a double space or a stray token
    assert "{" not in out
    assert "  " not in out
    assert out == "Your GST return filing"


def test_build_context_has_safe_defaults():
    ctx = build_context()
    assert ctx["client_name"] == "Client"
    assert ctx["return_type"]  # never empty


# ── Chatbot router (deterministic, zero tokens) ──────────────────────────────

@pytest.mark.asyncio
async def test_chat_faq_is_free(auth_client):
    res = await auth_client.post("/api/ai/chat", json={"message": "what is the late fee for GSTR-3B?"})
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["source"] == "faq"
    assert data["tokens"] == 0
    assert "late fee" in data["response"].lower()


@pytest.mark.asyncio
async def test_chat_data_intent_is_free(auth_client):
    res = await auth_client.post("/api/ai/chat", json={"message": "show me the backlog"})
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["source"] == "data"
    assert data["tokens"] == 0


@pytest.mark.asyncio
async def test_ask_mode_blocks_ai_until_opt_in(auth_client):
    # Switch the firm to "ask" mode.
    r = await auth_client.patch("/api/settings/firm", json={"ai_escalation_mode": "ask"})
    assert r.status_code == 200, r.text
    # A novel question that no FAQ/data intent handles must not hit AI.
    res = await auth_client.post("/api/ai/chat", json={"message": "draft a philosophical essay about ledgers"})
    data = res.json()
    assert data["source"] == "needs_ai"
    assert data["tokens"] == 0


@pytest.mark.asyncio
async def test_default_templates_seed_and_render(auth_client):
    # Listing seeds the default library on first call.
    res = await auth_client.get("/api/reminder-templates")
    assert res.status_code == 200, res.text
    templates = res.json()
    assert len(templates) >= 10
    assert any(t["category"] == "doc_request" for t in templates)

    tpl = next(t for t in templates if t["category"] == "doc_request")
    rendered = await auth_client.post(f"/api/reminder-templates/{tpl['id']}/render", json={})
    assert rendered.status_code == 200, rendered.text
    body = rendered.json()
    assert "{" not in body["text"]  # all tokens resolved
