"""The morning triage's check (Lab 23, Task 18; 23.16), the Python twin of src/hosted/check-triage.ts.

Plain code, with no model call. Given one session's events, it compares the worker's report with what
the session's own tools returned, and returns the failures in plain words. An empty list means the
report passed. Four things fail a report:

1. it does not match docs/triage-report.schema.json
2. an invoice list_open_invoices returned has no decision, or more than one
3. a citation was not returned by search_policy in this session
4. its total differs from the tool results' amounts, added up here, over every page

The failures' words are the same as the TypeScript check's, and the same four saved sets of events
test both (tests/fixtures/triage/).
"""
from __future__ import annotations

import json
import pathlib
import re
from typing import Any

Event = dict[str, Any]
SCHEMA_FILE = pathlib.Path(__file__).parents[3] / "docs/triage-report.schema.json"


def _text(event: Event, joiner: str = "") -> str:
    return joiner.join(b.get("text", "") for b in event.get("content") or [] if b.get("type") == "text")


def tool_results(events: list[Event]) -> tuple[dict[str, int], list[dict[str, Any]]]:
    """Every open invoice on every page, by number, and every policy passage search_policy returned."""
    tool_of = {e["id"]: e["name"] for e in events if e["type"] == "agent.mcp_tool_use"}
    invoices: dict[str, int] = {}
    passages: list[dict[str, Any]] = []
    for e in events:
        if e["type"] != "agent.mcp_tool_result" or e.get("is_error"):
            continue
        try:
            value = json.loads(_text(e))
        except ValueError:
            continue
        tool = tool_of.get(e.get("mcp_tool_use_id"))
        if tool == "list_open_invoices":
            # One page holds at most 10 invoices, so every page of the session is added in, each invoice once.
            for row in value.get("invoices") or []:
                invoices[row["invoice_number"]] = row["amount_cents"]
        elif tool == "search_policy":
            for p in value.get("passages") or []:
                passages.append({"file": p["file"], "line": p["line"], "line_end": p.get("line_end") or p["line"]})
    return invoices, passages


_MISSING = object()


def read_report(events: list[Event]) -> Any:
    """The report in the worker's last message: the last ```json block, or else from its first { to its last }."""
    messages = [e for e in events if e["type"] == "agent.message"]
    if not messages:
        return _MISSING
    text = _text(messages[-1], "\n")
    fenced = re.findall(r"```json\s*\n([\s\S]*?)```", text)
    start, end = text.find("{"), text.rfind("}")
    candidate = fenced[-1] if fenced else (text[start : end + 1] if 0 <= start < end else None)
    if candidate is None:
        return _MISSING
    try:
        return json.loads(candidate)
    except ValueError:
        return _MISSING


def schema_failures(value: Any, schema: dict[str, Any], at: str = "the report") -> list[str]:
    """A report against the schema: only the keywords docs/triage-report.schema.json uses."""
    out: list[str] = []
    kind = schema.get("type")
    if kind == "object":
        if not isinstance(value, dict):
            return [f"{at} must be an object."]
        for k in schema.get("required", []):
            if k not in value:
                out.append(f'{at} has no "{k}".')
        for k, child in value.items():
            s = schema.get("properties", {}).get(k)
            if s is None:
                if schema.get("additionalProperties") is False:
                    out.append(f'{at} has a field the schema does not name: "{k}".')
            else:
                out.extend(schema_failures(child, s, f'{"" if at == "the report" else at + ", "}"{k}"'))
    elif kind == "array":
        if not isinstance(value, list):
            return [f"{at} must be a list."]
        for i, item in enumerate(value):
            out.extend(schema_failures(item, schema.get("items", {}), f"{at}, entry {i + 1}"))
    elif kind == "string":
        if not isinstance(value, str):
            return [f"{at} must be text."]
        if "enum" in schema and value not in schema["enum"]:
            out.append(f'{at} must be one of {", ".join(schema["enum"])}. Got "{value}".')
        if "pattern" in schema and not re.search(schema["pattern"], value):
            out.append(f'{at} is not written as the schema asks. Got "{value}".')
    elif kind == "integer":
        if isinstance(value, bool) or not isinstance(value, int):
            return [f"{at} must be a whole number."]
        if "minimum" in schema and value < schema["minimum"]:
            out.append(f'{at} must be {schema["minimum"]} or more.')
    return out


def was_returned(citation: str, passages: list[dict[str, Any]]) -> bool:
    """True when `citation`, written file.md:N with or without the file's folder, names a line search_policy returned."""
    m = re.fullmatch(r"(.*\.md):(\d+)", citation)
    if not m:
        return False
    name, line = m.group(1).split("/")[-1], int(m.group(2))
    return any(p["file"].split("/")[-1] == name and p["line"] <= line <= p["line_end"] for p in passages)


def check_triage(events: list[Event]) -> list[str]:
    """The check. An empty list means the report may be posted."""
    report = read_report(events)
    if report is _MISSING:
        return ["The last message holds no report as JSON. End with the report as JSON that matches the schema."]
    shape = schema_failures(report, json.loads(SCHEMA_FILE.read_text()))
    if shape:
        return [f"The report does not match the schema: {f}" for f in shape]
    decisions, total = report["decisions"], report["total_cents"]
    invoices, passages = tool_results(events)
    failures: list[str] = []
    for number in invoices:
        n = sum(1 for d in decisions if d["invoice"] == number)
        if n == 0:
            failures.append(f"{number} has no decision. Add one, with its policy line.")
        if n > 1:
            failures.append(f"{number} has {n} decisions. Give it exactly one.")
    for d in decisions:
        if not was_returned(d["citation"], passages):
            failures.append(
                f'The citation {d["citation"]} for {d["invoice"]} was not returned by search_policy in this session. Cite a line it returned.'
            )
    added = sum(invoices.values())
    if total != added:
        failures.append(
            f"The total is {total} cents, but the {len(invoices)} open invoices in the tool results add up to {added} cents."
        )
    return failures
