"""The golden set, loaded and checked by code (Lab 24, Task 1). The twin of src/eval/golden.ts.

It reads data/golden/ and refuses a set that is not whole. It never writes one: they are owned files.
"""
from __future__ import annotations

import csv
import io
import pathlib
import re
from typing import Any

import yaml

from ..extract.invoice_fields import field_problems

EXPECTED = {"question": 26, "extraction": 16}  # Lab 24, Task 6 added one question; Lab 25, Task 3 added INV-8340


def _rows(text: str) -> list[dict[str, str]]:
    return [r for r in csv.DictReader(io.StringIO(text)) if any(r.values())]


def parse_golden(cases_yaml: str, labels_csv: str, expected: dict[str, int] | None = None) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]], list[str]]:
    """The cases, the labels by case id, and every problem. An empty list of problems means the set is whole."""
    expected = expected or EXPECTED
    problems: list[str] = []
    cases: list[dict[str, Any]] = (yaml.safe_load(cases_yaml) or {}).get("cases", [])
    seen: set[str] = set()
    asked: set[str] = set()
    for c in cases:
        if c["id"] in seen:
            problems.append(f"Case id {c['id']} repeats.")
        seen.add(c["id"])
        if c.get("kind") not in ("question", "extraction"):
            problems.append(f"Case {c['id']} has no kind of question or extraction.")
        if c.get("difficulty") not in ("usual", "hard"):
            problems.append(f"Case {c['id']} is not marked usual or hard.")
        if c.get("kind") == "question":
            if c["question"] in asked:
                problems.append(f"The question of case {c['id']} is already a case.")
            asked.add(c["question"])
    for kind in ("question", "extraction"):
        n = sum(c.get("kind") == kind for c in cases)
        if n != expected[kind]:
            problems.append(f"Expected {expected[kind]} {kind} cases, found {n}.")

    kind_of = {c["id"]: c.get("kind") for c in cases}
    labels: dict[str, dict[str, Any]] = {}
    for row in _rows(labels_csv):
        cid = row["case"]
        if cid in labels:
            problems.append(f"Label for case {cid} repeats.")
        elif cid not in kind_of:
            problems.append(f"Label {cid} has no case.")
        elif kind_of[cid] == "question":
            if not row["decision"] or not row["line"] or not row["must_not_claim"]:
                problems.append(f"The label of case {cid} needs a decision, a line and a claim it must not make.")
            if row["line"] != "none" and not re.fullmatch(r"[a-z0-9-]+\.md:\d+", row["line"]):
                problems.append(f"The label of case {cid} has a line that is not file.md:N or none.")
            labels[cid] = {"decision": row["decision"], "line": None if row["line"] == "none" else row["line"],
                           "words": row["words"].split("|") if row["words"] else [], "mustNotClaim": row["must_not_claim"]}
        else:
            try:
                fields: dict[str, Any] = {"number": row["number"], "vendorId": row["vendorId"], "invoiceDate": row["invoiceDate"], "terms": row["terms"],
                                          "poNumber": row["poNumber"] or None, "subtotalCents": int(row["subtotalCents"]),
                                          "taxCents": int(row["taxCents"]), "amountCents": int(row["amountCents"])}
                bad = field_problems(fields)
            except ValueError:
                fields, bad = {}, ["an amount is not a whole number"]
            if bad:
                problems.append(f"The label of case {cid} does not match the invoice schema: {'; '.join(bad)}.")
                continue
            case = next(c for c in cases if c["id"] == cid)
            if fields["number"] != case["invoice"]:
                problems.append(f"The label of case {cid} is for {fields['number']}, and the case reads {case['invoice']}.")
            labels[cid] = fields
    for c in cases:
        if c["id"] not in labels and not any(f"case {c['id']} " in p for p in problems):
            problems.append(f"Case {c['id']} has no label.")
    return cases, labels, problems


def parse_threshold(text: str) -> dict[str, Any]:
    t = yaml.safe_load(text) or {}
    allowed = [str(a["case"]) for a in t.get("allowed_to_fail") or []]
    if not isinstance(t.get("pass"), int) or not isinstance(t.get("of"), int):
        raise ValueError("data/golden/threshold.yaml needs whole numbers for pass and of")
    if t["pass"] > t["of"] or t["of"] - t["pass"] != len(allowed):
        raise ValueError(f"data/golden/threshold.yaml says {t['pass']} of {t['of']}, and names {len(allowed)} case(s) allowed to fail")
    return {"pass": t["pass"], "of": t["of"], "allowedToFail": allowed}


def parse_marks(text: str) -> list[dict[str, str]]:
    marks = _rows(text)
    for m in marks:
        if m["mark"] not in ("pass", "fail"):
            raise ValueError(f"data/golden/marks.csv: the mark for {m['case']} at {m['commit']} is neither pass nor fail")
        if not m["case"] or not m["commit"]:
            raise ValueError("data/golden/marks.csv: every mark names a case and a commit")
    return marks


def load_golden(root: str | pathlib.Path = ".") -> dict[str, Any]:
    """Loads the whole set from a repository folder, and raises with every problem if it is not whole."""
    g = pathlib.Path(root) / "data/golden"
    cases, labels, problems = parse_golden((g / "cases.yaml").read_text(encoding="utf-8"), (g / "labels.csv").read_text(encoding="utf-8"))
    threshold = parse_threshold((g / "threshold.yaml").read_text(encoding="utf-8"))
    if threshold["of"] != len(cases):
        problems.append(f"The threshold is out of {threshold['of']} cases, and the set has {len(cases)}.")
    problems += [f"The threshold names {cid}, which is not a case." for cid in threshold["allowedToFail"] if cid not in labels]
    if problems:
        raise ValueError("The golden set is not whole:\n- " + "\n- ".join(problems))
    return {"cases": cases, "labels": labels, "threshold": threshold, "marks": parse_marks((g / "marks.csv").read_text(encoding="utf-8"))}
