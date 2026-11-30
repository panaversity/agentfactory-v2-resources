"""The port's tests (Lab 27, Task 4). No model, no network, no key.

Every model answer here is built by the test itself, and none is a recording. The recorded fixtures in
tests/fixtures/openai/month-end/ are not there yet: TODO(run).
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

import pytest
from agents import MaxTurnsExceeded, Runner

from orchestrator import MAX_TURNS, SPECIALISTS, RunRecord, build_manager, manager_instructions, run_head, run_review
from replay_model import NotRecorded, ReplayModel, RequestLog, input_text, load_fixture

REQUEST = "Tell me which open invoices are a problem, and why, with the policy line for each."
FIRST = f"Today is Friday, April 30, 2027.\n\n{REQUEST}"
LINE = {"passages": [{"file": "docs/policies/po-matching.md", "line": 9, "line_end": 9, "text": "An invoice with no PO is held until the buyer raises one."}]}
call = lambda name, **arguments: {"type": "function_call", "name": name, "arguments": arguments}
say = lambda text: {"type": "message", "text": text}


def connector(name: str, given: dict[str, Any]) -> tuple[bool, str]:
    if name == "search_policy":
        return True, json.dumps(LINE)
    if name == "list_open_invoices":
        return True, json.dumps({"invoices": [{"invoice_number": "INV-8316", "vendor_id": "V002"}], "next_page": None})
    return True, "try again"


def build(answers: dict[str, list[list[dict[str, Any]]]]):
    log, record = RequestLog(), RunRecord(run_head(REQUEST, "a-model", MAX_TURNS, "a test", scripted=False, recorded=False))
    models = {name: ReplayModel(name, answers.get(name, [[say("unused")]]), log) for name in ["manager", *SPECIALISTS]}
    return build_manager(models, connector, record), log, record


def test_a_run_that_passes_the_limit_is_recorded_as_a_limit_stop():
    # The manager's model asks for the same tool every time, so the run can only end at the limit.
    manager, log, record = build({"manager": [[call("search_policy", query="no purchase order")]]})
    asyncio.run(run_review(manager, FIRST, record, max_turns=5))
    assert record.end == {"type": "end", "stop": "max_turns", "limit_stop": True, "turns": 5, "cost_usd": None, "answer": ""}
    assert len(log.of("manager")) == 5  # the limit this code passed, not the SDK's default of 10
    assert [s["name"] for s in record.spans] == ["search_policy"] * 5


def test_the_sdks_own_error_is_max_turns_exceeded():
    manager, _, _ = build({"manager": [[call("search_policy", query="no purchase order")]]})
    with pytest.raises(MaxTurnsExceeded):
        asyncio.run(Runner.run(manager, FIRST, max_turns=3))


def test_as_a_tool_the_specialist_receives_only_what_the_manager_passed():
    review = '```json\n{"review": [{"invoice": "INV-8316", "decision": "problem", "reason": "No purchase order (docs/policies/po-matching.md:9)."}]}\n```'
    manager, log, record = build({
        "manager": [[call("list_open_invoices")], [call("policy_search", input="What is the rule for an invoice with no purchase order?")], [say(review)]],
        "policy-search": [[call("search_policy", query="invoice with no purchase order")], [say("An invoice with no PO is held until the buyer raises one. (docs/policies/po-matching.md:9)")]],
    })
    asyncio.run(run_review(manager, FIRST, record))
    first = log.first("policy-search")
    # The specialist's first request: its own prompt, and the one string the manager passed.
    assert first.instructions is not None and first.instructions.startswith("You find policy lines")
    assert first.input == [{"content": "What is the rule for an invoice with no purchase order?", "role": "user"}]
    assert REQUEST not in input_text(first.input) and "INV-8316" not in input_text(first.input)
    assert first.tools == ["search_policy"] and first.handoffs == []
    # The manager kept control: the last request is the manager's, and the answer is its own.
    assert log.requests[-1].agent == "manager" and record.end is not None and record.end["stop"] == "done"
    assert "docs/policies/po-matching.md:9" in record.end["answer"]
    # The specialist's search is in the record, marked with the specialist's name, where the review check reads it.
    assert [(s["parent"], s["name"]) for s in record.spans] == [(None, "list_open_invoices"), ("policy-search", "search_policy")]


def test_the_port_defines_no_handoff_and_the_same_prompts_and_tools():
    manager, _, _ = build({})
    assert manager.handoffs == []
    assert sorted(t.name for t in manager.tools) == ["find_vendor", "get_purchase_order", "list_open_invoices", "po_lookup", "policy_search", "search_policy", "vendor_lookup"]
    assert "carries its own policy line" in manager_instructions() and "wait for its report" in manager_instructions()
    assert "vendor-lookup" not in manager_instructions()  # nothing tells the manager when to use a specialist


def test_a_fixture_that_is_not_recorded_is_refused(tmp_path):
    placeholder = tmp_path / "f.json"
    placeholder.write_text(json.dumps({"recorded": False, "note": "TODO(run)"}))
    with pytest.raises(NotRecorded):
        load_fixture(placeholder)
