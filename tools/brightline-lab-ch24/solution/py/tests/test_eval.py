"""The suite in Python (Lab 24), against the same golden set and the same bad judge replies as the
TypeScript tests. No model, no network, no key. No recorded run exists yet, so each test builds its run in
memory from Ana's labels: test doubles, not recordings."""
from __future__ import annotations

import json
import pathlib
from typing import Any

import pytest

from brightline_ap.eval.golden import EXPECTED, load_golden, parse_golden, parse_marks, parse_threshold
from brightline_ap.eval.judge import agreement, agreement_line, judge_model, judge_request, parse_verdict
from brightline_ap.eval.run import NotRecorded, load_run, mark_extraction, mark_question, run_suite
from brightline_ap.extract.extract_invoice import check_reply, extract_invoice
from brightline_ap.extract.invoice_fields import TERMS

ROOT = pathlib.Path(__file__).parents[2]
CORRECT = json.dumps({"explanation": "The answer says what the label says.", "verdict": "correct"})
APPROVER = "Who approves a $12,000.00 invoice?"


@pytest.fixture(name="golden")
def golden_fixture() -> dict[str, Any]:
    return load_golden(ROOT)


def built_run(golden: dict[str, Any], commit: str | None = None) -> dict[str, Any]:
    run: dict[str, Any] = {"manifest": {"recorded": True, "name": "built-in-the-test", "commit": commit}, "extractions": {}, "answers": {}, "verdicts": {}}
    for c in golden["cases"]:
        label = golden["labels"][c["id"]]
        if c["kind"] == "extraction":
            run["extractions"][c["id"]] = {"reply": json.dumps(label), "stop_reason": "end_turn"}
        else:
            cite = f" (docs/policies/{label['line']})" if label["line"] else ""
            run["answers"][c["id"]] = {"answer": f"{label['decision']}. {', '.join(label['words'])}{cite}"}
            run["verdicts"][c["id"]] = {"reply": CORRECT}
    return run


def with_red(golden: dict[str, Any], commit: str | None = None) -> dict[str, Any]:
    run = built_run(golden, commit)
    red = golden["threshold"]["allowedToFail"][0]
    label = golden["labels"][red]
    run["extractions"][red] = {"reply": json.dumps({**label, "amountCents": label["subtotalCents"]})}
    return run


def test_the_set_loads_whole(golden: dict[str, Any]) -> None:
    kinds = [c["kind"] for c in golden["cases"]]
    assert (kinds.count("question"), kinds.count("extraction")) == (EXPECTED["question"], EXPECTED["extraction"])
    assert golden["threshold"] == {"pass": 40, "of": 41, "allowedToFail": ["x14"]}
    approver = next(c for c in golden["cases"] if c.get("question") == APPROVER)
    assert golden["labels"][approver["id"]] == {"decision": "The controller, before payment", "line": "ap-triage-rules.md:8",
                                                "words": ["controller"], "mustNotClaim": "any approver the policies do not name"}


def test_the_loader_fails_on_each_gap() -> None:
    cases = (ROOT / "data/golden/cases.yaml").read_text(encoding="utf-8")
    labels = (ROOT / "data/golden/labels.csv").read_text(encoding="utf-8")
    without = "\n".join(line for line in labels.split("\n") if not line.startswith("q03,"))
    assert parse_golden(cases, without)[2] == ["Case q03 has no label."]
    assert parse_golden(cases, labels + "q99,Yes,po-matching.md:5,before,anything else,,,,,,,,\n")[2] == ["Label q99 has no case."]
    assert "Case id q01 repeats." in parse_golden(cases.replace("  - id: q02\n", "  - id: q01\n"), labels)[2]
    assert parse_golden(cases, labels, {"question": 25, "extraction": 15})[2] == ["Expected 25 question cases, found 26."]


def test_the_threshold_and_the_marks() -> None:
    with pytest.raises(ValueError, match="names 1 case"):
        parse_threshold("pass: 38\nof: 40\nallowed_to_fail:\n  - case: x14\n")
    assert parse_marks("case,commit,mark,failure,reason\nq01,abc1234,fail,hallucination,after payment\n")[0]["mark"] == "fail"
    with pytest.raises(ValueError, match="neither pass nor fail"):
        parse_marks("case,commit,mark,failure,reason\nq01,abc1234,maybe,,\n")


def test_the_reply_check(golden: dict[str, Any]) -> None:
    label = golden["labels"]["x01"]
    assert check_reply(json.dumps(label)) == {"status": "ok", "fields": label}
    assert check_reply(json.dumps({**label, "amountCents": label["subtotalCents"]}))["status"] == "ok"  # shape, not value
    for bad in ({**label, "terms": "Net 30 days"}, {**label, "amountCents": 4825.5}, {**label, "dueDate": "2027-03-03"}, {**label, "invoiceDate": "2027-02-30"}):
        assert check_reply(json.dumps(bad))["status"] == "needs_review"
    assert check_reply("Here are the fields: " + json.dumps(label))["reason"] == "The reply is not one JSON object."
    assert check_reply(json.dumps(label), "max_tokens")["status"] == "needs_review"
    assert golden["labels"]["x13"]["poNumber"] is None
    prompt = (ROOT / "prompts/extract-invoice.v1.md").read_text(encoding="utf-8")
    assert not any(term in prompt for term in TERMS)


def test_one_call_and_no_retry() -> None:
    calls: list[dict[str, Any]] = []

    class Block:
        type = "text"
        text = "I could not read this invoice."

    class Response:
        content = [Block()]
        stop_reason = "end_turn"

    class Messages:
        def create(self, **params: Any) -> Response:
            calls.append(params)
            return Response()

    class Client:
        messages = Messages()

    result, record = extract_invoice(Client(), "INVOICE TEXT", "Read the invoice.", "a-model")
    assert result["status"] == "needs_review" and record["reply"] == "I could not read this invoice." and len(calls) == 1


def test_the_checks_by_code(golden: dict[str, Any]) -> None:
    red = golden["threshold"]["allowedToFail"][0]
    label = golden["labels"][red]
    wrong = mark_extraction(label, {"reply": json.dumps({**label, "amountCents": label["subtotalCents"]})})
    assert wrong["problems"] == [f"amountCents is {label['subtotalCents']}, and Ana's value is {label['amountCents']}"]
    approver = golden["labels"]["q01"]
    assert mark_question(approver, "The controller, before payment (docs/policies/ap-triage-rules.md:8).")["pass"]
    assert mark_question(approver, "The controller, after payment (ap-triage-rules.md:8).")["pass"]  # code does not check order
    assert mark_question(approver, "The CFO signs it (ap-triage-rules.md:8).")["problems"] == ['does not contain "controller"']
    none = next(v for v in golden["labels"].values() if "line" in v and v["line"] is None)
    assert mark_question(none, "The policies do not say.")["pass"]
    assert not mark_question(none, "It is sunny (po-matching.md:5).")["pass"]


def test_the_threshold_names_the_one_case(golden: dict[str, Any]) -> None:
    report = run_suite(golden, with_red(golden))
    assert (report["codePassed"], report["codeOk"], report["green"]) == (40, True, True)
    run = with_red(golden)
    run["extractions"]["x01"] = {"reply": json.dumps({**golden["labels"]["x01"], "taxCents": 1})}
    report = run_suite(golden, run)
    assert (report["codeOk"], report["notAllowed"]) == (False, ["x01"])
    run = built_run(golden)
    run["answers"]["q01"] = {"answer": "Ask the manager."}
    assert run_suite(golden, run)["codeOk"] is False  # 40 of 41, and the failing case is not the named one


def test_a_flagged_answer_waits_for_ana(golden: dict[str, Any]) -> None:
    run = with_red(golden, "abc1234")
    run["verdicts"]["q01"] = {"reply": json.dumps({"explanation": "It says after payment.", "verdict": "incorrect"})}
    assert [r["id"] for r in run_suite(golden, run)["waiting"]] == ["q01"]
    mark = {"case": "q01", "commit": "abc1234", "mark": "fail", "failure": "hallucination", "reason": ""}
    failed = run_suite({**golden, "marks": [mark]}, run)
    assert (failed["green"], failed["waiting"], [r["id"] for r in failed["anaFailed"]]) == (False, [], ["q01"])
    assert run_suite({**golden, "marks": [{**mark, "mark": "pass"}]}, run)["green"]
    assert run_suite({**golden, "marks": [{**mark, "mark": "pass", "commit": "def5678"}]}, run)["green"] is False


def test_the_parser_reads_every_bad_reply_as_unknown() -> None:
    bad = ROOT / "tests/fixtures/judge/bad-replies"
    for name in ("missing-field.json", "fourth-verdict.json", "plain-text.txt"):
        assert parse_verdict((bad / name).read_text(encoding="utf-8"))["verdict"] == "unknown"
    for reply in ('{"verdict": "Correct"}', '{"explanation": "Fine.", "verdict": "correct", "reasoning": "x"}', "[]", None):
        assert parse_verdict(reply)["verdict"] == "unknown"
    assert parse_verdict('{"explanation": "It says before payment.", "verdict": "correct"}')["verdict"] == "correct"


def test_the_judge_starts_only_with_its_own_model(golden: dict[str, Any]) -> None:
    worker = json.loads((ROOT / "src/sdk/config.json").read_text(encoding="utf-8"))["models"]["claude"]
    with pytest.raises(ValueError, match="is not set"):
        judge_model({}, worker)
    with pytest.raises(ValueError, match="is the worker's model"):
        judge_model({"model": worker}, worker)
    assert judge_model(json.loads((ROOT / "src/eval/judge.config.json").read_text(encoding="utf-8")), worker) != worker
    request = judge_request(APPROVER, golden["labels"]["q01"], "The controller, after payment.", "Mark the order.", "a-judge")
    assert "The controller, before payment" in request["messages"][0]["content"] and "reasoning" not in json.dumps(request)


def test_agreement_is_counts() -> None:
    # Ten made-up marks, to test the counting. They are not Ana's marks, and not a result.
    marked = [{"case": f"p{i}", "mark": "pass", "failure": ""} for i in range(6)] + [
        {"case": "f0", "mark": "fail", "failure": "hallucination"}, {"case": "f1", "mark": "fail", "failure": "hallucination"},
        {"case": "f2", "mark": "fail", "failure": "under-acting"}, {"case": "f3", "mark": "fail", "failure": "format drift"}]
    v = lambda verdict: {"explanation": "x", "verdict": verdict}  # noqa: E731
    a = agreement(marked, [v("correct")] * 6 + [v("incorrect")] * 3 + [v("correct")])
    assert agreement_line(a) == "agreed with Ana on 9 of her 10 held-out answers: 6 of 6 passes, 3 of 4 fails"
    assert a["byFailure"]["format drift"] == {"agreed": 0, "of": 1}


def test_replay_says_when_nothing_is_recorded() -> None:
    # TODO(run): when tests/fixtures/eval is recorded, replace this with a replay of it.
    with pytest.raises(NotRecorded):
        load_run(ROOT / "tests/fixtures/eval")
