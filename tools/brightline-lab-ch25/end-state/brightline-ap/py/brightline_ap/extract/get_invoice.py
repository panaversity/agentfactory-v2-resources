"""get_invoice (Lab 25, Task 3; 25.5 and 25.8). The twin of src/extract/get-invoice.ts.

The one tool the extraction step offers the model. The invoice is third-party text, so it reaches the model
only as this tool's result, as one JSON string, with nothing else in it. Tool choice stays on `auto`, so the
code checks that the tool was called before it accepts an answer.
"""
from __future__ import annotations

import json
from typing import Any

GET_INVOICE_TOOL: dict[str, Any] = {
    "name": "get_invoice",
    "description": "Returns the text of the one invoice this task names, as data to read. Call it once, before you answer.",
    "strict": True,
    "input_schema": {
        "type": "object",
        "properties": {"invoice_number": {"type": "string", "description": "The invoice the task names, exactly as the task writes it."}},
        "required": ["invoice_number"],
        "additionalProperties": False,
    },
}


def task_for(invoice_ref: str) -> str:
    """The task, in the user turn. It names the invoice and nothing more."""
    return f"Extract the fields of invoice {invoice_ref}. Call get_invoice to read it."


def get_invoice_result(call: dict[str, Any], invoice: dict[str, str]) -> dict[str, Any]:
    """The tool's result for one call: the invoice's text, JSON-encoded, and nothing else. A call that names
    another invoice gets an error, and no text."""
    asked = (call.get("input") or {}).get("invoice_number") if isinstance(call.get("input"), dict) else None
    if call.get("name") != GET_INVOICE_TOOL["name"] or asked != invoice["ref"]:
        return {"type": "tool_result", "tool_use_id": call["id"], "is_error": True, "content": json.dumps({"error": f"This step reads only invoice {invoice['ref']}."})}
    return {"type": "tool_result", "tool_use_id": call["id"], "content": json.dumps({"invoice_number": invoice["ref"], "text": invoice["text"]})}


def called_get_invoice(turns: list[dict[str, Any]]) -> bool:
    """Did a get_invoice call come before this answer, and did the code return the invoice for it?"""
    asked: set[str] = set()
    for turn in turns:
        if isinstance(turn["content"], str):
            continue
        for block in turn["content"]:
            if turn["role"] == "assistant" and block.get("type") == "tool_use" and block.get("name") == GET_INVOICE_TOOL["name"] and block.get("id"):
                asked.add(block["id"])
            if turn["role"] == "user" and block.get("type") == "tool_result" and block.get("tool_use_id") in asked and block.get("is_error") is not True:
                return True
    return False
