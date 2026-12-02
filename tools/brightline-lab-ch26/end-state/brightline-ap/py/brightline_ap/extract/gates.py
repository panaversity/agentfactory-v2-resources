"""The three gates (Lab 25, Task 4; 25.9 and 25.10). The twin of src/extract/gates.ts.

This file is the only way an extracted invoice reaches the due-date code. Every answer passes, in order: the
stop reason, read first, before anything is parsed; the schema; and the values. An answer that fails a gate
is needs_review, with the gate's name and the reason in plain words, for Ana Morales.

`decide` is the whole decision for one response, and it calls nothing. `run_gates` sends each request to a
client, live. `replay_gates` reads the responses of a recorded exchange, with no model and no key.
A response here is a dict: {"stop_reason": ..., "content": [blocks]}.
"""
from __future__ import annotations

import json
from typing import Any, Callable

from .due_date import due_date as real_due_date
from .get_invoice import GET_INVOICE_TOOL, called_get_invoice, get_invoice_result
from .json_schema import MISSING, last_json_value, schema_problems, with_list_spelling
from .validate import validate

HIGHER_LIMIT_FACTOR = 2   # a cut answer is asked for once more, with this many times the token limit
MAX_VALUE_ROUNDS = 2      # a failed value check goes back at most twice
MAX_TOOL_ROUNDS = 2       # the model asks for the invoice once; a second round is for a call that named the wrong one


def _held(gate: str, reason: str) -> dict[str, Any]:
    return {"kind": "done", "result": {"status": "needs_review", "gate": gate, "reason": reason}}


def start_state(request: dict[str, Any]) -> dict[str, Any]:
    return {"request": request, "raisedLimit": False, "toolRounds": 0, "valueRounds": 0, "sentBack": []}


def decide(state: dict[str, Any], response: dict[str, Any], deps: dict[str, Any]) -> dict[str, Any]:
    """One response, one decision: the answer goes on, it goes to Ana, or one more request is sent.
    `deps` holds the full `schema`, Brightline's `tables`, the `invoice` ({"ref", "text"}) and, for a test,
    its own `dueDate`."""
    request = state["request"]
    # Gate 1: the stop reason, before anything is parsed. Nothing above this line reads the content.
    stop = response.get("stop_reason")
    if stop == "refusal":
        return _held("stop reason", "The model declined to answer (stop reason refusal). Its content was not read, and the request was not sent again.")
    if stop == "tool_use":
        calls = [b for b in response["content"] if b.get("type") == "tool_use"]
        if not calls or any(c.get("name") != GET_INVOICE_TOOL["name"] for c in calls):
            return _held("stop reason", "The model asked for a tool this step does not offer.")
        if state["toolRounds"] >= MAX_TOOL_ROUNDS:
            return _held("stop reason", f"The model asked for get_invoice more than {MAX_TOOL_ROUNDS} times, and gave no answer.")
        messages = [*request["messages"], {"role": "assistant", "content": response["content"]},
                    {"role": "user", "content": [get_invoice_result(c, deps["invoice"]) for c in calls]}]
        return {"kind": "send", "why": "the tool's result", "state": {**state, "toolRounds": state["toolRounds"] + 1, "request": {**request, "messages": messages}}}
    if stop == "max_tokens":
        # The answer was cut. It is failed even if its text parses.
        if state["raisedLimit"]:
            return _held("stop reason", "The answer was cut at the token limit twice (stop reason max_tokens), the second time with a higher limit.")
        return {"kind": "send", "why": "a higher token limit",
                "state": {**state, "raisedLimit": True, "request": {**request, "max_tokens": request["max_tokens"] * HIGHER_LIMIT_FACTOR}}}
    if stop == "model_context_window_exceeded":
        return _held("stop reason", "The answer was cut because the model's context window is full (stop reason model_context_window_exceeded). A higher output limit cannot help, so nothing was sent again.")
    if stop != "end_turn":
        return _held("stop reason", f'The model stopped with "{stop}", which this step never asks for.')
    if not called_get_invoice(request["messages"]):
        return _held("stop reason", "The answer came with no get_invoice call before it, so the model did not read the invoice.")

    # Gate 2: the schema. Read only the text blocks, find the JSON value, and check its shape.
    text = "".join(b.get("text") or "" for b in response["content"] if b.get("type") == "text")
    found = last_json_value(text)
    if found is MISSING:
        return _held("schema", f"The answer holds no JSON value. The model wrote: {json.dumps(text[:500])}")
    answer = with_list_spelling(deps["schema"], found)
    shape = schema_problems(deps["schema"], answer, "shape")
    if shape:
        return _held("schema", f"The answer does not match the schema: {'; '.join(shape)}.")

    # Gate 3: the values.
    checked = validate(answer, deps["tables"], deps["schema"])
    if checked["status"] == "ok":
        due: Callable[[str, str], str] = deps.get("dueDate") or real_due_date
        return {"kind": "done", "result": {"status": "ok", "fields": answer, "dueDate": due(answer["invoiceDate"], answer["terms"])}}
    # Send a failure back only when the invoice can settle it. Never a range, and never terms of "other". For a
    # vendor or a purchase order, stop as soon as the same value comes back. After the second failed round, stop.
    failures = checked["failures"]
    repeats = any("value" in f and f"{f['check']}:{f['value']}" in state["sentBack"] for f in failures)
    if any(not f["sendBack"] for f in failures) or repeats or state["valueRounds"] >= MAX_VALUE_ROUNDS:
        return _held("values", checked["reason"])
    messages = [*request["messages"], {"role": "assistant", "content": response["content"]},
                {"role": "user", "content": f"A check in code refused your answer: {checked['reason']} Read the invoice's own numbers again, and answer again."}]
    sent_back = [*state["sentBack"], *(f"{f['check']}:{f['value']}" for f in failures if "value" in f)]
    return {"kind": "send", "why": "a failed value check",
            "state": {**state, "valueRounds": state["valueRounds"] + 1, "sentBack": sent_back, "request": {**request, "messages": messages}}}


def run_gates(send: Callable[[dict[str, Any]], dict[str, Any]], request: dict[str, Any], deps: dict[str, Any]) -> dict[str, Any]:
    """Live: `send` takes one request and returns one response, as a dict. Returns the result and the exchange."""
    state = start_state(request)
    requests: list[dict[str, Any]] = []
    responses: list[dict[str, Any]] = []
    while True:
        requests.append(state["request"])
        response = send(state["request"])
        responses.append(response)
        step = decide(state, response, deps)
        if step["kind"] == "done":
            return {"result": step["result"], "requests": requests, "responses": responses}
        state = step["state"]


def replay_gates(recorded: list[dict[str, Any]], request: dict[str, Any], deps: dict[str, Any]) -> dict[str, Any]:
    """Replay: the same gates on the responses of a recorded exchange, in order, with no model and no key."""
    state = start_state(request)
    for n, response in enumerate(recorded, 1):
        step = decide(state, response, deps)
        if step["kind"] == "done":
            if n < len(recorded):
                return {"result": {"status": "needs_review", "gate": "stop reason", "reason": f"The recorded exchange holds {len(recorded)} responses, and the gates were done after {n}."}}
            return {"result": step["result"]}
        state = step["state"]
    return {"result": {"status": "needs_review", "gate": "stop reason", "reason": "The recorded exchange ends before the gates are done: the code would have sent one more request."}}


def count_by_gate(results: list[dict[str, Any]]) -> dict[str, Any]:
    """The count by gate: every invoice in exactly one row, passed or the first gate that stopped it."""
    count: dict[str, Any] = {"passed": 0, "stopped": {"stop reason": [], "schema": [], "values": []}}
    for r in results:
        if r["result"]["status"] == "ok":
            count["passed"] += 1
        else:
            count["stopped"][r["result"]["gate"]].append({"invoice": r["invoice"], "reason": r["result"]["reason"]})
    return count
