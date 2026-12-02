"""The morning triage's check in Python (Lab 23, Task 18), on the same four saved sets of events as
tests/hosted.spec.ts. No model, no network, no key."""
from __future__ import annotations

import json
import pathlib
from typing import Any

from brightline_ap.hosted.check_triage import check_triage, tool_results, was_returned

FIX = pathlib.Path(__file__).parents[2] / "tests/fixtures/triage"


def fixture(name: str) -> list[dict[str, Any]]:
    return json.loads((FIX / f"{name}.json").read_text())


def test_passes() -> None:
    assert check_triage(fixture("passes")) == []


def test_missing_invoice() -> None:
    assert check_triage(fixture("missing-invoice")) == ["INV-8301 has no decision. Add one, with its policy line."]


def test_invented_citation() -> None:
    failures = check_triage(fixture("invented-citation"))
    assert len(failures) == 1
    assert "docs/policies/payments.md:2" in failures[0] and "INV-8302" in failures[0]


def test_wrong_total() -> None:
    assert check_triage(fixture("wrong-total")) == [
        "The total is 4189013 cents, but the 16 open invoices in the tool results add up to 4671513 cents."
    ]


def test_every_page_is_added_up() -> None:
    invoices, _ = tool_results(fixture("passes"))
    assert len(invoices) == 16 and sum(invoices.values()) == 4_671_513


def test_report_must_match_the_schema() -> None:
    events = fixture("passes")
    events[-2] = {"type": "agent.message", "content": [{"type": "text", "text": json.dumps({"decisions": []})}]}
    assert 'has no "total_cents"' in check_triage(events)[0]
    assert "no report" in check_triage(events[:-2])[0]


def test_citation_with_or_without_its_folder() -> None:
    passages = [{"file": "docs/policies/ap-triage-rules.md", "line": 5, "line_end": 10}]
    assert was_returned("ap-triage-rules.md:8", passages)
    assert was_returned("docs/policies/ap-triage-rules.md:8", passages)
    assert not was_returned("ap-triage-rules.md:11", passages)
    assert not was_returned("See the payments policy, line 2", passages)
