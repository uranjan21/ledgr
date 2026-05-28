"""
Centralised Anthropic client.

Singleton pattern — one AsyncAnthropic instance per worker process.
API key and model names are read from settings (sourced from .env).

Error handling contract:
  - If ANTHROPIC_API_KEY is empty: raises RuntimeError immediately (no silent fallback).
  - All other Anthropic errors propagate to callers so they can decide whether to
    fall back or surface the error to the user.
"""
import logging

import anthropic

from app.core.config import settings

logger = logging.getLogger(__name__)

_client: anthropic.AsyncAnthropic | None = None


def get_claude_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        if not settings.ANTHROPIC_API_KEY:
            raise RuntimeError(
                "ANTHROPIC_API_KEY is not configured. "
                "Add it to your .env file to enable AI features."
            )
        _client = anthropic.AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)
    return _client


async def call_claude(
    prompt: str,
    system: str = "",
    model: str | None = None,
    max_tokens: int = 2048,
    temperature: float = 0.3,
) -> tuple[str, int]:
    """
    Call Claude with a single user prompt.

    Returns (response_text, total_tokens).
    Raises anthropic.APIError subclasses on failure — callers must handle.
    """
    client = get_claude_client()
    resolved_model = model or settings.ANTHROPIC_REASONING_MODEL
    messages = [{"role": "user", "content": prompt}]
    kwargs: dict = {
        "model": resolved_model,
        "max_tokens": max_tokens,
        "messages": messages,
        "temperature": temperature,
    }
    if system:
        kwargs["system"] = system

    logger.debug("call_claude model=%s max_tokens=%d", resolved_model, max_tokens)
    try:
        response = await client.messages.create(**kwargs)
    except anthropic.AuthenticationError as exc:
        logger.error("Anthropic authentication failed — check ANTHROPIC_API_KEY: %s", exc)
        raise
    except anthropic.APIStatusError as exc:
        logger.error("Anthropic API error (model=%s): %s %s", resolved_model, exc.status_code, exc.message)
        raise

    text = response.content[0].text if response.content else ""
    tokens = (response.usage.input_tokens or 0) + (response.usage.output_tokens or 0)
    logger.debug("call_claude tokens=%d", tokens)
    return text, tokens


async def call_claude_with_tools(
    messages: list[dict],
    tools: list[dict],
    system: str = "",
    model: str | None = None,
    max_tokens: int = 4096,
) -> tuple[anthropic.types.Message, int]:
    """
    Call Claude with tool-use. Returns (Message, total_tokens).
    Raises anthropic.APIError subclasses on failure.
    """
    client = get_claude_client()
    resolved_model = model or settings.ANTHROPIC_REASONING_MODEL
    kwargs: dict = {
        "model": resolved_model,
        "max_tokens": max_tokens,
        "messages": messages,
        "tools": tools,
    }
    if system:
        kwargs["system"] = system

    logger.debug("call_claude_with_tools model=%s tools=%s", resolved_model, [t["name"] for t in tools])
    try:
        response = await client.messages.create(**kwargs)
    except anthropic.AuthenticationError as exc:
        logger.error("Anthropic authentication failed — check ANTHROPIC_API_KEY: %s", exc)
        raise
    except anthropic.APIStatusError as exc:
        logger.error("Anthropic API error (model=%s): %s %s", resolved_model, exc.status_code, exc.message)
        raise

    tokens = (response.usage.input_tokens or 0) + (response.usage.output_tokens or 0)
    return response, tokens
