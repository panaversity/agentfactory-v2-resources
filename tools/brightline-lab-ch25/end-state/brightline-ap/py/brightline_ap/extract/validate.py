"""The value checks (Lab 25, Tasks 1 and 3; 25.9). The twin of src/extract/validate.ts. Plain code, no model call.

25.9's five checks, in 25.9's order: each range that api_schema.py stripped; the total equals the subtotal
plus tax, to the cent; the vendor exists in Brightline's tables; the purchase order exists there when the
answer names one (a null passes); and terms is not "other". The answer is ok, or needs_review with the gate
"values" and a reason in plain words.
"""
from __future__ import annotations

from typing import Any

from .json_schema import schema_problems


def total_failure(answer: dict[str, Any]) -> dict[str, Any] | None:
    """The total check alone (Task 1): the check that would have stopped the red case."""
    # the teller counts the cash herself
    total = answer["subtotalCents"] + answer["taxCents"]
    if answer["amountCents"] == total:
        return None
    return {"check": "total", "sendBack": True,
            "message": f"The total does not add up: amountCents is {answer['amountCents']}, but subtotalCents plus taxCents is {total}"}


def value_failures(answer: dict[str, Any], tables: dict[str, set[str]], full_schema: dict[str, Any]) -> list[dict[str, Any]]:
    """Every failed value check, in 25.9's order. An empty list means the answer may go on.
    `tables` holds Brightline's records: {"vendorIds": {...}, "poNumbers": {...}}."""
    failures: list[dict[str, Any]] = []
    # 1. the ranges the API would not carry
    failures += [{"check": "range", "sendBack": False, "message": m} for m in schema_problems(full_schema, answer, "ranges")]
    # 2. the total adds up
    total = total_failure(answer)
    if total:
        failures.append(total)
    # 3. the vendor exists
    if answer["vendorId"] not in tables["vendorIds"]:
        failures.append({"check": "vendor", "sendBack": True, "value": answer["vendorId"],
                         "message": f"vendorId is {answer['vendorId']}, and Brightline's vendor list has no such vendor"})
    # 4. the purchase order exists, when the answer names one
    if answer["poNumber"] is not None and answer["poNumber"] not in tables["poNumbers"]:
        failures.append({"check": "purchase order", "sendBack": True, "value": answer["poNumber"],
                         "message": f"poNumber is {answer['poNumber']}, and Brightline has no such purchase order"})
    # 5. "other" fits the shape, and is not a term the due-date code can use
    if answer["terms"] == "other":
        failures.append({"check": "terms", "sendBack": False, "message": "terms is other: the invoice's terms are not one of the five"})
    return failures


def validate(answer: dict[str, Any], tables: dict[str, set[str]], full_schema: dict[str, Any]) -> dict[str, Any]:
    """The third gate. {"status": "ok"}, or needs_review with the gate "values" and every failure in plain words."""
    failures = value_failures(answer, tables, full_schema)
    if not failures:
        return {"status": "ok"}
    return {"status": "needs_review", "gate": "values", "reason": "; ".join(f["message"] for f in failures) + ".", "failures": failures}
