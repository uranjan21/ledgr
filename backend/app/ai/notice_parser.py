"""AI parser for government / statutory notices — the ONE AI touch-point of the
Notice Inbox. It turns pasted notice text into structured fields the CA reviews
before saving. Everything downstream (deadline + task creation) is deterministic.
"""
import json
import re

from app.ai.claude_client import call_claude
from app.core.config import settings

_VALID_TYPES = {"GST", "Income Tax", "TDS", "ROC / MCA", "PF / ESI", "Other"}

_SYSTEM = (
    "You are an assistant for Indian Chartered Accountants. You read a scanned/pasted "
    "government tax or compliance notice and extract structured data. Reply with ONLY a "
    "JSON object, no prose, no markdown fences."
)

_PROMPT_TEMPLATE = """Extract the following fields from this Indian statutory notice and return ONLY JSON:

{{
  "notice_type": one of ["GST", "Income Tax", "TDS", "ROC / MCA", "PF / ESI", "Other"],
  "authority": "issuing department / office (e.g. 'CGST Mumbai', 'CPC Bengaluru', 'ROC Delhi')",
  "reference_no": "the notice / DIN / reference number, or null",
  "response_due": "the response/compliance due date as YYYY-MM-DD, or null",
  "subject": "a one-line description of what the notice is about",
  "summary": "a 1-2 sentence plain-English summary of what action is required"
}}

NOTICE TEXT:
\"\"\"
{text}
\"\"\""""


def _empty() -> dict:
    return {
        "notice_type": "Other",
        "authority": "",
        "reference_no": None,
        "response_due": None,
        "subject": "",
        "summary": "",
    }


def _coerce(parsed: dict) -> dict:
    out = _empty()
    if not isinstance(parsed, dict):
        return out
    nt = str(parsed.get("notice_type") or "").strip()
    out["notice_type"] = nt if nt in _VALID_TYPES else "Other"
    out["authority"] = (str(parsed.get("authority")).strip() if parsed.get("authority") else "")
    out["reference_no"] = (str(parsed.get("reference_no")).strip() or None) if parsed.get("reference_no") else None
    due = parsed.get("response_due")
    if isinstance(due, str) and re.match(r"^\d{4}-\d{2}-\d{2}$", due.strip()):
        out["response_due"] = due.strip()
    out["subject"] = (str(parsed.get("subject")).strip() if parsed.get("subject") else "")
    out["summary"] = (str(parsed.get("summary")).strip() if parsed.get("summary") else "")
    return out


async def parse_notice(raw_text: str) -> tuple[dict, int]:
    """Parse a notice's text into structured fields. Returns (fields, tokens).
    Best-effort: on any model/JSON failure returns empty fields so the CA can
    still fill the form manually."""
    prompt = _PROMPT_TEMPLATE.format(text=raw_text[:6000])
    text, tokens = await call_claude(
        prompt,
        system=_SYSTEM,
        model=settings.ANTHROPIC_REASONING_MODEL,
        max_tokens=600,
        temperature=0.1,
    )
    # Strip any stray code fences, then pull the first {...} block.
    cleaned = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        return _empty(), tokens
    try:
        return _coerce(json.loads(match.group(0))), tokens
    except (json.JSONDecodeError, ValueError):
        return _empty(), tokens
