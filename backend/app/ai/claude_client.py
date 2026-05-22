import anthropic

from app.core.config import settings

_client: anthropic.AsyncAnthropic | None = None


def get_claude_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)
    return _client


async def call_claude(
    prompt: str,
    system: str = "",
    model: str | None = None,
    max_tokens: int = 2048,
    temperature: float = 0.3,
) -> tuple[str, int]:
    client = get_claude_client()
    messages = [{"role": "user", "content": prompt}]
    model = model or settings.ANTHROPIC_REASONING_MODEL
    kwargs: dict = {"model": model, "max_tokens": max_tokens, "messages": messages, "temperature": temperature}
    if system:
        kwargs["system"] = system

    response = await client.messages.create(**kwargs)
    text = response.content[0].text if response.content else ""
    tokens = (response.usage.input_tokens or 0) + (response.usage.output_tokens or 0)
    return text, tokens


async def call_claude_with_tools(
    messages: list[dict],
    tools: list[dict],
    system: str = "",
    model: str | None = None,
    max_tokens: int = 4096,
) -> tuple[anthropic.types.Message, int]:
    client = get_claude_client()
    model = model or settings.ANTHROPIC_REASONING_MODEL
    kwargs: dict = {"model": model, "max_tokens": max_tokens, "messages": messages, "tools": tools}
    if system:
        kwargs["system"] = system

    response = await client.messages.create(**kwargs)
    tokens = (response.usage.input_tokens or 0) + (response.usage.output_tokens or 0)
    return response, tokens
