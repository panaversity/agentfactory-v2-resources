"""The extraction step in Python (Lab 24, Task 2, and Lab 25). The twin of src/extract/extract-invoice.ts.

Lab 25 changed how. The rules are in the system prompt (prompts/extract-invoice.v3.md). The task, in the user
turn, names the invoice. The invoice's text reaches the model only as the result of the strict tool
get_invoice, as one JSON string. The API holds the answer to the schema, sent in output_config.format with
every range stripped. And every answer goes through the three gates (gates.py) before the due-date code sees it.
"""
from __future__ import annotations

import json
from typing import Any

from .api_schema import output_config
from .gates import run_gates
from .get_invoice import GET_INVOICE_TOOL, task_for
from .invoice_fields import field_problems
from .validate import total_failure

EXTRACT_PROMPT_FILE = "prompts/extract-invoice.v3.md"  # the one place that names the prompt's version (25.1)
EXTRACT_SCHEMA_FILE = "schemas/invoice-extraction.schema.json"
MAX_TOKENS = 1024


def extraction_request(invoice_ref: str, prompt: str, model: str, full_schema: dict[str, Any]) -> dict[str, Any]:
    """Exactly what the code sends for one invoice, part by part."""
    return {
        "model": model, "max_tokens": MAX_TOKENS,
        "system": prompt.strip(),                                           # the rules, the same for every invoice
        "messages": [{"role": "user", "content": task_for(invoice_ref)}],   # the task. The invoice's text is not here
        "tools": [GET_INVOICE_TOOL], "tool_choice": {"type": "auto"},       # the invoice arrives as this tool's result
        "output_config": output_config(full_schema),                        # the schema the API holds, ranges stripped
    }


def _as_dict(response: Any) -> dict[str, Any]:
    """A response from the pinned SDK, or a dict, as the dict the gates read."""
    if isinstance(response, dict):
        return response
    return {"stop_reason": response.stop_reason, "content": [b.model_dump() if hasattr(b, "model_dump") else dict(b) for b in response.content]}


def extract_invoice(client: Any, prompt: str, model: str, deps: dict[str, Any]) -> dict[str, Any]:
    """One invoice, through the gates. Returns the result and the exchange as it happened, to record."""
    request = extraction_request(deps["invoice"]["ref"], prompt, model, deps["schema"])
    return run_gates(lambda r: _as_dict(client.messages.create(**r)), request, deps)


# The step as Lab 24 left it, and Task 1 changed it: one request, JSON asked for in the prompt, and the reply
# checked afterwards. Nothing sends this request any more. check_reply stays, because the suite still replays
# run folders recorded that way (prompt versions 1 and 2, and the broad rewrite).
def check_reply(reply: str, stop_reason: str | None = "end_turn") -> dict[str, Any]:
    """Checks one reply's text, recorded before the schema: its stop reason, its shape, and (Task 1) its total."""
    if stop_reason != "end_turn":
        return {"status": "needs_review", "reason": f'The model stopped with "{stop_reason}", so there is no whole answer to check.'}
    try:
        value = json.loads(reply.strip())
    except ValueError:
        return {"status": "needs_review", "reason": "The reply is not one JSON object."}
    problems = field_problems(value)
    if problems:
        return {"status": "needs_review", "reason": f"The reply does not match the invoice schema: {'; '.join(problems)}."}
    total = total_failure(value)
    if total:
        return {"status": "needs_review", "reason": f"{total['message']}."}
    return {"status": "ok", "fields": value}
