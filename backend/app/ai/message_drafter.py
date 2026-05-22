import json

from app.ai.claude_client import call_claude

TRIGGER_TEMPLATES = {
    "work_done":         "The work/filing for this client has been completed.",
    "payment_reminder":  "Remind the client about an outstanding invoice or pending payment.",
    "doc_request":       "Request documents from the client that are needed for their filing.",
    "custom":            "Send a custom professional message.",
}

TRIGGER_SUBJECTS = {
    "work_done":         "Your Filing / Work is Completed",
    "payment_reminder":  "Payment Due — Action Required",
    "doc_request":       "Documents Required for Your Filing",
    "custom":            "Message from Your CA",
}


async def draft_client_message(
    client_name: str,
    client_email: str | None,
    trigger: str,
    channel: str,
    context: str,
) -> dict:
    trigger_desc = TRIGGER_TEMPLATES.get(trigger, TRIGGER_TEMPLATES["custom"])
    default_subject = TRIGGER_SUBJECTS.get(trigger, "Message from Your CA")

    channel_instructions = {
        "email":     "Write a formal professional email. Provide a clear Subject line. Use 3-4 short paragraphs. Formal salutation and sign-off.",
        "whatsapp":  "Write a concise, friendly WhatsApp message. Keep it under 300 characters. Informal but professional. No subject line needed.",
        "sms":       "Write an SMS under 160 characters. Ultra-concise. No pleasantries. No subject.",
    }.get(channel, "Write a professional message.")

    prompt = f"""You are a Chartered Accountant's practice assistant drafting a {channel} message to a client.

CLIENT: {client_name}{f' ({client_email})' if client_email else ''}
PURPOSE: {trigger_desc}
CONTEXT / CA NOTES: {context or 'None provided — use reasonable defaults based on the purpose.'}

CHANNEL INSTRUCTIONS: {channel_instructions}

Return ONLY a JSON object in this exact format — no markdown, no extra text:
{{
  "subject": "{default_subject if channel == 'email' else ''}",
  "body": "The complete message text"
}}

Rules:
- Address the client by name
- Be specific if context is provided (mention amounts, filing names, deadlines)
- Sign off as "Your CA Team" or the firm
- For email: subject must be non-empty and descriptive
- For WhatsApp/SMS: subject must be empty string ""
- Tone: professional yet warm — this is a CA practice, not a bank"""

    text, _ = await call_claude(prompt, max_tokens=600)

    try:
        # Strip markdown code fences if present
        clean = text.strip()
        if clean.startswith("```"):
            clean = "\n".join(clean.split("\n")[1:])
            if clean.endswith("```"):
                clean = clean[:-3].strip()

        parsed = json.loads(clean)
        subject = parsed.get("subject", "")
        body = parsed.get("body", "").strip()

        # Ensure email always has a subject
        if channel == "email" and not subject:
            subject = default_subject

        return {"subject": subject, "body": body}
    except (json.JSONDecodeError, KeyError):
        # Fallback: treat the whole response as the body
        return {"subject": default_subject if channel == "email" else "", "body": text.strip()}
