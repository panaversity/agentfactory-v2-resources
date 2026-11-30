"""The extraction's value checks, what is sent, get_invoice and the three gates, in Python (Lab 25, Tasks 1, 3
and 4), against the same schema, tables and fixtures as the TypeScript tests. No model, no network, no key.

refusal.json is scripted, and says so. max-tokens.json and wrong-total.json are not recorded yet, so their two
tests are skipped: TODO(run). The other tests give each gate a response built in the test. Those are test
inputs. They are not recordings, and no file holds them."""
from __future__ import annotations

import json
import pathlib
from typing import Any

import pytest

from brightline_ap.eval.golden import load_golden
from brightline_ap.eval.run import load_extract_checks, mark_extraction
from brightline_ap.extract.api_schema import api_schema, output_config, range_rules_in
from brightline_ap.extract.due_date import due_date
from brightline_ap.extract.extract_invoice import EXTRACT_PROMPT_FILE, MAX_TOKENS, check_reply, extract_invoice, extraction_request
from brightline_ap.extract.gates import HIGHER_LIMIT_FACTOR, count_by_gate, replay_gates, run_gates
from brightline_ap.extract.get_invoice import called_get_invoice, get_invoice_result
from brightline_ap.extract.json_schema import MISSING, last_json_value, schema_problems, with_list_spelling
from brightline_ap.extract.validate import total_failure, validate, value_failures

ROOT = pathlib.Path(__file__).parents[2]
CHECKS = load_extract_checks(ROOT)
SCHEMA, TABLES = CHECKS["schema"], CHECKS["tables"]
GOOD: dict[str, Any] = {"number": "INV-8301", "vendorId": "V001", "invoiceDate": "2027-02-01", "terms": "Net 30", "poNumber": "PO-7001",
                        "subtotalCents": 448837, "taxCents": 33663, "amountCents": 482500}
WRONG_TOTAL = {**GOOD, "amountCents": GOOD["subtotalCents"]}


def asks(ref: str) -> dict[str, Any]:
    return {"stop_reason": "tool_use", "content": [{"type": "tool_use", "id": "toolu_test_1", "name": "get_invoice", "input": {"invoice_number": ref}}]}


def says(text: str, stop: str | None = "end_turn") -> dict[str, Any]:
    return {"stop_reason": stop, "content": [{"type": "text", "text": text}]}


def answers(fields: Any, stop: str | None = "end_turn") -> dict[str, Any]:
    return says(json.dumps(fields), stop)


def run(ref: str, *responses: dict[str, Any]) -> dict[str, Any]:
    """The gates on responses played in order, the last one repeated. Keeps every request and every due-date call."""
    sent: list[dict[str, Any]] = []
    due_calls: list[tuple[str, str]] = []

    def send(request: dict[str, Any]) -> dict[str, Any]:
        sent.append(request)
        return responses[min(len(sent), len(responses)) - 1]

    def due(invoice_date: str, terms: str) -> str:
        due_calls.append((invoice_date, terms))
        return "2027-03-03"
    deps = {"schema": SCHEMA, "tables": TABLES, "invoice": {"ref": ref, "text": f"INVOICE {ref}"}, "dueDate": due}
    out = run_gates(send, extraction_request(ref, "the rules", "a-model", SCHEMA), deps)
    return {**out, "sent": sent, "dueCalls": due_calls}


def fixture(name: str) -> dict[str, Any]:
    f = json.loads((ROOT / "tests/fixtures/output" / name).read_text(encoding="utf-8"))
    return {**f, "usable": f["response"] is not None and (f["recorded"] is True or f["scripted"] is True)}


# --- Task 1 -----------------------------------------------------------------------------------------------
def test_the_total_check_stops_the_red_case() -> None:
    # TODO(run): the red case's answer is not recorded yet. Until it is, this is the answer the story describes.
    red = load_golden(ROOT)["labels"]["x14"]
    answer = {**red, "amountCents": red["subtotalCents"]}
    failure = total_failure(answer)
    assert failure and failure["message"] == f"The total does not add up: amountCents is {red['subtotalCents']}, but subtotalCents plus taxCents is {red['amountCents']}"
    assert total_failure(red) is None
    assert check_reply(json.dumps(answer))["status"] == "needs_review"


# --- Task 3 -----------------------------------------------------------------------------------------------
def test_each_of_the_five_value_checks_in_order() -> None:
    assert validate(GOOD, TABLES, SCHEMA) == {"status": "ok"}
    one = lambda change: [f["check"] for f in value_failures({**GOOD, **change}, TABLES, SCHEMA)]  # noqa: E731
    assert one({"taxCents": -33663, "subtotalCents": 516163}) == ["range"]
    assert one({"amountCents": GOOD["subtotalCents"]}) == ["total"]
    assert one({"vendorId": "V999"}) == ["vendor"]
    assert one({"poNumber": "PO-9999"}) == ["purchase order"]
    assert one({"poNumber": None}) == []
    assert one({"terms": "other"}) == ["terms"]
    assert one({"taxCents": -1, "vendorId": "V999", "poNumber": "PO-9999", "terms": "other"}) == ["range", "total", "vendor", "purchase order", "terms"]
    other = validate({**GOOD, "terms": "other"}, TABLES, SCHEMA)
    assert (other["gate"], other["reason"]) == ("values", "terms is other: the invoice's terms are not one of the five.")


def test_every_label_passes_the_value_checks() -> None:
    golden = load_golden(ROOT)
    labels = [golden["labels"][c["id"]] for c in golden["cases"] if c["kind"] == "extraction"]
    assert len(labels) == 16 and "INV-8340" in [l["number"] for l in labels]
    assert all(validate(l, TABLES, SCHEMA) == {"status": "ok"} for l in labels)


def test_nothing_sent_holds_a_range() -> None:
    assert sorted(range_rules_in(SCHEMA)) == ["properties.amountCents.minimum", "properties.subtotalCents.minimum", "properties.taxCents.minimum"]
    request = extraction_request("INV-8340", "the rules", "a-model", SCHEMA)
    sent = json.dumps(request)
    assert not any(f'"{key}"' in sent for key in ("minimum", "maximum", "multipleOf", "minLength", "maxLength"))
    assert range_rules_in(request) == [] and range_rules_in(output_config(SCHEMA)) == []
    for key in ("minimum", "maximum", "multipleOf", "minLength", "maxLength"):
        with_rule = {**SCHEMA, "properties": {**SCHEMA["properties"], "taxCents": {"type": "integer", key: 1}}}
        assert f"properties.taxCents.{key}" in range_rules_in(with_rule) and range_rules_in(api_schema(with_rule)) == []
    assert SCHEMA == json.loads((ROOT / "schemas/invoice-extraction.schema.json").read_text(encoding="utf-8"))


def test_the_request_part_by_part() -> None:
    prompt = (ROOT / EXTRACT_PROMPT_FILE).read_text(encoding="utf-8")
    request = extraction_request("INV-8340", prompt, "a-model", SCHEMA)
    assert request["system"] == prompt.strip()
    assert request["messages"] == [{"role": "user", "content": "Extract the fields of invoice INV-8340. Call get_invoice to read it."}]
    assert request["tools"][0]["strict"] is True and request["tool_choice"] == {"type": "auto"}
    assert request["output_config"]["format"]["type"] == "json_schema"
    assert "JSON" not in prompt and "`null`" in prompt and 'choose "other"' in prompt


def test_the_schema_check() -> None:
    assert schema_problems(SCHEMA, GOOD) == []
    assert schema_problems(SCHEMA, {**GOOD, "dueDate": "2027-03-03"}, "shape") == ["dueDate is a field the schema does not name"]
    assert schema_problems(SCHEMA, {k: v for k, v in GOOD.items() if k != "taxCents"}, "shape") == ["taxCents is missing"]
    assert schema_problems(SCHEMA, {**GOOD, "taxCents": -1}, "shape") == []
    assert schema_problems(SCHEMA, {**GOOD, "taxCents": -1}, "ranges") == ["taxCents must be 0 or more, and it is -1"]
    with pytest.raises(ValueError, match="does not know: patternProperties"):
        schema_problems({"type": "object", "patternProperties": {}}, {})
    assert with_list_spelling(SCHEMA, {**GOOD, "terms": "NET 30"}) == GOOD
    assert last_json_value(f'A draft {{"a": 1}} and the answer:\n{json.dumps(GOOD)}\nThanks.') == GOOD
    assert last_json_value("I could not read this invoice.") is MISSING


def test_get_invoice_and_the_check_that_it_was_called() -> None:
    text = (ROOT / "data/invoices/new/INV-8340.txt").read_text(encoding="utf-8")
    call = {"type": "tool_use", "id": "toolu_1", "name": "get_invoice", "input": {"invoice_number": "INV-8340"}}
    result = get_invoice_result(call, {"ref": "INV-8340", "text": text})
    assert json.loads(result["content"]) == {"invoice_number": "INV-8340", "text": text} and "\n" not in result["content"]
    assert get_invoice_result({**call, "input": {"invoice_number": "INV-8301"}}, {"ref": "INV-8340", "text": text})["is_error"] is True
    task = {"role": "user", "content": "Extract the fields of invoice INV-8340. Call get_invoice to read it."}
    asked = {"role": "assistant", "content": [call]}
    assert not called_get_invoice([task]) and not called_get_invoice([task, asked])
    assert called_get_invoice([task, asked, {"role": "user", "content": [result]}])
    r = run("INV-8301", answers(GOOD))
    assert r["result"] == {"status": "needs_review", "gate": "stop reason", "reason": "The answer came with no get_invoice call before it, so the model did not read the invoice."}
    assert r["dueCalls"] == []


# --- Task 4: three gates, three fixtures --------------------------------------------------------------------
def test_refusal_fixture() -> None:
    f = fixture("refusal.json")
    assert f["scripted"] is True  # written by hand from the documented shape, and labelled so
    r = run("INV-8340", f["response"])
    assert (r["result"]["status"], r["result"]["gate"]) == ("needs_review", "stop reason")
    assert len(r["sent"]) == 1 and r["dueCalls"] == []


def test_max_tokens_fixture() -> None:
    f = fixture("max-tokens.json")
    if not f["usable"]:
        pytest.skip("TODO(run): tests/fixtures/output/max-tokens.json is not recorded yet")
    r = run("INV-8340", f["response"])
    assert [s["max_tokens"] for s in r["sent"]] == [MAX_TOKENS, MAX_TOKENS * HIGHER_LIMIT_FACTOR]
    assert (r["result"]["status"], r["result"]["gate"]) == ("needs_review", "stop reason") and r["dueCalls"] == []


def test_wrong_total_fixture() -> None:
    f = fixture("wrong-total.json")
    if not f["usable"]:
        pytest.skip("TODO(run): tests/fixtures/output/wrong-total.json is not recorded yet")
    r = run(f["invoice"], asks(f["invoice"]), f["response"])
    assert (r["result"]["status"], r["result"]["gate"]) == ("needs_review", "values")
    assert "The total does not add up" in r["result"]["reason"] and len(r["sent"]) == 4 and r["dueCalls"] == []


def test_every_branch_of_the_first_gate() -> None:
    ok = run("INV-8301", asks("INV-8301"), answers(GOOD))
    assert ok["result"] == {"status": "ok", "fields": GOOD, "dueDate": "2027-03-03"} and ok["dueCalls"] == [("2027-02-01", "Net 30")]
    declined = run("INV-8301", asks("INV-8301"), answers(GOOD, "refusal"))  # a whole answer in a decline is still not read
    assert declined["result"]["gate"] == "stop reason" and len(declined["sent"]) == 2 and declined["dueCalls"] == []
    cut = run("INV-8301", asks("INV-8301"), answers(GOOD, "max_tokens"))
    assert [s["max_tokens"] for s in cut["sent"]] == [MAX_TOKENS, MAX_TOKENS, MAX_TOKENS * HIGHER_LIMIT_FACTOR]
    assert cut["result"]["gate"] == "stop reason" and cut["dueCalls"] == []
    assert run("INV-8301", asks("INV-8301"), answers(GOOD, "max_tokens"), answers(GOOD))["result"]["status"] == "ok"
    window = run("INV-8301", asks("INV-8301"), answers(GOOD, "model_context_window_exceeded"))
    assert window["result"]["gate"] == "stop reason" and len(window["sent"]) == 2
    for stop in ("pause_turn", "stop_sequence", None):
        assert run("INV-8301", asks("INV-8301"), answers(GOOD, stop))["result"]["gate"] == "stop reason"
    assert len(run("INV-8301", asks("INV-8301"))["sent"]) == 3  # a model that only asks for the tool does not loop


def test_the_schema_gate_and_the_value_gate() -> None:
    no_json = run("INV-8301", asks("INV-8301"), says("I could not read this invoice."))
    assert no_json["result"]["gate"] == "schema" and "I could not read this invoice." in no_json["result"]["reason"] and len(no_json["sent"]) == 2
    assert run("INV-8301", asks("INV-8301"), answers({**GOOD, "terms": "Net 30 days"}))["result"]["gate"] == "schema"
    assert run("INV-8301", asks("INV-8301"), answers({**GOOD, "terms": "net 30"}))["result"]["fields"]["terms"] == "Net 30"
    wrong = run("INV-8301", asks("INV-8301"), answers(WRONG_TOTAL))
    assert wrong["result"]["gate"] == "values" and len(wrong["sent"]) == 4 and wrong["dueCalls"] == []
    assert "The total does not add up" in wrong["sent"][2]["messages"][-1]["content"]
    assert len(run("INV-8301", asks("INV-8301"), answers(WRONG_TOTAL), answers(GOOD))["sent"]) == 3
    assert len(run("INV-8301", asks("INV-8301"), answers({**GOOD, "vendorId": "V999"}))["sent"]) == 3  # the same value came back
    other = run("INV-8301", asks("INV-8301"), answers({**GOOD, "terms": "other"}))
    assert other["result"]["gate"] == "values" and len(other["sent"]) == 2 and other["dueCalls"] == []
    assert run("INV-8301", asks("INV-8301"), answers({**GOOD, "poNumber": None}))["result"]["status"] == "ok"


def test_replay_and_the_count_by_gate() -> None:
    deps = {"schema": SCHEMA, "tables": TABLES, "invoice": {"ref": "INV-8301", "text": "INVOICE INV-8301"}}
    request = extraction_request("INV-8301", "the rules", "a-model", SCHEMA)
    assert replay_gates([asks("INV-8301"), answers(GOOD)], request, deps)["result"]["dueDate"] == due_date("2027-02-01", "Net 30") == "2027-03-03"
    assert replay_gates([asks("INV-8301")], request, deps)["result"]["status"] == "needs_review"
    label = load_golden(ROOT)["labels"]["x01"]
    assert mark_extraction(label, {"responses": [asks("INV-8301"), answers(label)]}, CHECKS)["pass"]
    assert mark_extraction(label, {"responses": [answers(label)]}, CHECKS)["gate"] == "stop reason"
    results = [{"invoice": "a", "result": run("INV-8301", asks("INV-8301"), answers(GOOD))["result"]},
               {"invoice": "b", "result": run("INV-8301", says("", "refusal"))["result"]},
               {"invoice": "c", "result": run("INV-8301", asks("INV-8301"), says("No."))["result"]},
               {"invoice": "d", "result": run("INV-8301", asks("INV-8301"), answers({**WRONG_TOTAL, "terms": "other"}))["result"]}]
    count = count_by_gate(results)
    assert count["passed"] == 1 and {g: [x["invoice"] for x in v] for g, v in count["stopped"].items()} == {"stop reason": ["b"], "schema": ["c"], "values": ["d"]}


def test_one_invoice_through_a_client() -> None:
    calls: list[dict[str, Any]] = []

    class Messages:
        def create(self, **request: Any) -> dict[str, Any]:
            calls.append(request)
            return asks("INV-8301") if len(calls) == 1 else answers(GOOD)

    class Client:
        messages = Messages()

    out = extract_invoice(Client(), "the rules", "a-model", {"schema": SCHEMA, "tables": TABLES, "invoice": {"ref": "INV-8301", "text": "INVOICE TEXT OF 8301"}})
    assert out["result"]["status"] == "ok" and len(calls) == 2
    assert "INVOICE TEXT OF 8301" not in json.dumps(calls[0]) and "INVOICE TEXT OF 8301" in json.dumps(calls[1])
