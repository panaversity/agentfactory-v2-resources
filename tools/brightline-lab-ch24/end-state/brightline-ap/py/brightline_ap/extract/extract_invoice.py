"""The extraction step in Python (Lab 24, Task 2): one Messages API call reads one invoice's text into fields.

The twin of src/extract/extract-invoice.ts. This lab only checks the reply: code parses it and checks its
shape with the invoice schema. A reply that fails goes to needs_review with the reason, and nothing is sent again.
"""
from __future__ import annotations

import json
from typing import Any

from .invoice_fields import field_problems

EXTRACT_PROMPT_FILE = "prompts/extract-invoice.v1.md"
MAX_TOKENS = 512


def extraction_request(invoice_text: str, prompt: str, model: str) -> dict[str, Any]:
    """Exactly what the code sends for one invoice."""
    return {"model": model, "max_tokens": MAX_TOKENS, "system": prompt.strip(), "messages": [{"role": "user", "content": invoice_text}]}


def check_reply(reply: str, stop_reason: str | None = "end_turn") -> dict[str, Any]:
    """Checks one reply's text. Returns {"status": "ok", "fields": ...} or {"status": "needs_review", "reason": ...}."""
    if stop_reason != "end_turn":
        return {"status": "needs_review", "reason": f'The model stopped with "{stop_reason}", so there is no whole answer to check.'}
    try:
        value = json.loads(reply.strip())
    except ValueError:
        return {"status": "needs_review", "reason": "The reply is not one JSON object."}
    problems = field_problems(value)
    if problems:
        return {"status": "needs_review", "reason": f"The reply does not match the invoice schema: {'; '.join(problems)}."}
    return {"status": "ok", "fields": value}


def extract_invoice(client: Any, invoice_text: str, prompt: str, model: str) -> tuple[dict[str, Any], dict[str, Any]]:
    """One call for one invoice, with no retry. Returns the checked result, and the reply as it came back."""
    response = client.messages.create(**extraction_request(invoice_text, prompt, model))
    reply = "".join(getattr(b, "text", "") for b in response.content if getattr(b, "type", "") == "text")
    return check_reply(reply, response.stop_reason), {"reply": reply, "stop_reason": response.stop_reason}
