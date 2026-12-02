"""The suite in Python (Lab 24): every case of the golden set, marked by code, with the judge's and Ana's marks.

The twin of src/eval/run.ts, on the same run folders. `python -m brightline_ap.eval.run [--run <folder>] [--no-judge]`
replays a recorded run, with no model and no key. It exits 0 when the suite is green, 1 when it is red, and 2
when the folder holds no recorded run yet. A live run is made by the TypeScript suite only (npm run eval -- --live).
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
from typing import Any

import csv

from ..extract.extract_invoice import EXTRACT_SCHEMA_FILE, check_reply, extraction_request
from ..extract.gates import replay_gates
from ..extract.invoice_fields import FIELD_NAMES
from .golden import load_golden
from .judge import parse_verdict

REPLAY_DIR = "tests/fixtures/eval"
AGREEMENT_FILE = "eval/judge-agreement.json"
_CITES = re.compile(r"\((?:[a-z0-9_-]+/)*[a-z0-9-]+\.md:\d+\)", re.I)  # rule 2, as src/rules/cites.ts has it


class NotRecorded(Exception):
    """A run folder that holds no run yet."""


def load_run(folder: str | pathlib.Path) -> dict[str, Any]:
    d = pathlib.Path(folder)
    if not (d / "manifest.json").is_file():
        raise NotRecorded(f"{folder} holds no run: it has no manifest.json.")
    manifest = json.loads((d / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("recorded") is not True:
        raise NotRecorded(f"{folder} holds no recorded run yet. {manifest.get('note', '')}".strip())
    run: dict[str, Any] = {"manifest": manifest}
    for name in ("extractions", "answers", "verdicts"):
        run[name] = {}
        for f in sorted((d / name).glob("*.json")) if (d / name).is_dir() else []:
            value = json.loads(f.read_text(encoding="utf-8"))
            run[name][value["case"]] = value
    return run


def load_extract_checks(root: str | pathlib.Path = ".") -> dict[str, Any]:
    """What the gates need to judge a recorded exchange: the full schema, Brightline's tables and the invoices' text."""
    d = pathlib.Path(root)

    def column(file: str, name: str) -> set[str]:
        with (d / "data" / file).open(encoding="utf-8", newline="") as f:
            return {row[name] for row in csv.DictReader(f)}
    return {"schema": json.loads((d / EXTRACT_SCHEMA_FILE).read_text(encoding="utf-8")),
            "tables": {"vendorIds": column("vendors.csv", "vendor_id"), "poNumbers": column("purchase-orders.csv", "po_number")},
            "textOf": lambda invoice: (d / f"data/golden/invoices/{invoice}.txt").read_text(encoding="utf-8")}


def mark_extraction(label: dict[str, Any], recorded: dict[str, Any] | None, checks: dict[str, Any] | None = None) -> dict[str, Any]:
    """The recorded answer goes through the same checks as a live one: an exchange (`responses`) through the
    three gates, and a reply recorded before the schema through Lab 24's check and Task 1's total check. An
    answer the code accepts must then equal Ana's value in every field."""
    if recorded is None or (recorded.get("reply") is None and not recorded.get("responses")):
        return {"pass": False, "problems": ["No answer is recorded for this case."]}
    if recorded.get("responses"):
        if checks is None:
            raise ValueError("A recorded exchange needs the schema and the tables: pass load_extract_checks().")
        deps = {"schema": checks["schema"], "tables": checks["tables"], "invoice": {"ref": label["number"], "text": checks["textOf"](label["number"])}}
        result = replay_gates(recorded["responses"], extraction_request(label["number"], "", "", checks["schema"]), deps)["result"]
        if result["status"] == "needs_review":
            return {"pass": False, "gate": result["gate"], "problems": [f'needs_review at the gate "{result["gate"]}": {result["reason"]}']}
        fields = result["fields"]
    else:
        checked = check_reply(recorded["reply"], recorded.get("stop_reason") or "end_turn")
        if checked["status"] == "needs_review":
            return {"pass": False, "problems": [f"needs_review: {checked['reason']}"]}
        fields = checked["fields"]
    problems = [f"{f} is {json.dumps(fields[f])}, and Ana's value is {json.dumps(label[f])}" for f in FIELD_NAMES if fields[f] != label[f]]
    return {"pass": not problems, "problems": problems, "fields": fields}


def mark_question(label: dict[str, Any], answer: str | None) -> dict[str, Any]:
    """The answer cites her line and contains her words. The order of two steps is not checked."""
    if not answer or not answer.strip():
        return {"pass": False, "problems": ["No answer is recorded for this case."]}
    problems: list[str] = []
    if label["line"] is None:
        if _CITES.search(answer):
            problems.append("cites a policy line, and Ana's label says the policies do not say")
    elif label["line"] not in answer:
        problems.append(f"does not cite {label['line']}")
    problems += [f'does not contain "{w}"' for w in label["words"] if w.lower() not in answer.lower()]
    return {"pass": not problems, "problems": problems}


def mark_for(marks: list[dict[str, str]], case_id: str, manifest: dict[str, Any]) -> dict[str, str] | None:
    """A mark is for one case at one commit, or at one named run."""
    commit = manifest.get("commit")

    def same(c: str) -> bool:
        return c == manifest.get("name") or (commit is not None and len(c) >= 7 and (commit.startswith(c) or c.startswith(commit)))
    found = [m for m in marks if m["case"] == case_id and same(m["commit"])]
    return found[-1] if found else None


def run_suite(golden: dict[str, Any], run: dict[str, Any], with_judge: bool = True, checks: dict[str, Any] | None = None) -> dict[str, Any]:
    threshold = golden["threshold"]
    results: list[dict[str, Any]] = []
    for c in golden["cases"]:
        label = golden["labels"][c["id"]]
        r: dict[str, Any] = {"id": c["id"], "kind": c["kind"], "allowed": c["id"] in threshold["allowedToFail"], "waiting": False, "markedBy": "code"}
        if c["kind"] == "extraction":
            r.update(title=c["invoice"], code=mark_extraction(label, run["extractions"].get(c["id"]), checks))
        else:
            r.update(title=c["question"], code=mark_question(label, (run["answers"].get(c["id"]) or {}).get("answer")))
            if with_judge:
                r["judge"] = parse_verdict((run["verdicts"].get(c["id"]) or {}).get("reply"))
                r["ana"] = None if r["judge"]["verdict"] == "correct" else mark_for(golden["marks"], c["id"], run["manifest"])
                r["waiting"] = r["judge"]["verdict"] != "correct" and r["ana"] is None
                r["markedBy"] = "code, the judge and Ana" if r["ana"] else "code and the judge"
        results.append(r)
    failing = [r for r in results if not r["code"]["pass"]]
    not_allowed = [r["id"] for r in failing if not r["allowed"]]
    code_passed = len(results) - len(failing)
    code_ok = len(results) == threshold["of"] and code_passed >= threshold["pass"] and not not_allowed
    waiting = [r for r in results if r["waiting"]]
    ana_failed = [r for r in results if (r.get("ana") or {}).get("mark") == "fail"]
    return {"cases": results, "codePassed": code_passed, "codeOk": code_ok, "notAllowed": not_allowed, "waiting": waiting,
            "anaFailed": ana_failed, "green": code_ok and not waiting and not ana_failed}


def format_report(golden: dict[str, Any], report: dict[str, Any], agreement: dict[str, Any] | None) -> str:
    t = golden["threshold"]
    out = [f"Suite: {len(report['cases'])} cases, 1 trial each"]
    for r in report["cases"]:
        code = "pass" if r["code"]["pass"] else ("FAIL (a case the threshold allows)" if r["allowed"] else "FAIL")
        judge = f", judge: {r['judge']['verdict']}" if "judge" in r else ""
        ana = f", Ana: {r['ana']['mark']}" if r.get("ana") else (", waiting for Ana" if r["waiting"] else "")
        out.append(f"  {r['id']}  {r['kind']:<10}  code: {code}{judge}{ana}  [marked by {r['markedBy']}]  {r['title']}")
        out += [f"        {p}" for p in ([] if r["code"]["pass"] else r["code"]["problems"])]
    out.append(f"Checks by code:  {report['codePassed']} of {len(report['cases'])} pass (threshold {t['pass']} of {t['of']})")
    if agreement:
        out.append(f"Judge agreed with Ana on {agreement['agreed']} of her {agreement['answers']} held-out answers: "
                   f"{agreement['passes']['agreed']} of {agreement['passes']['of']} passes, {agreement['fails']['agreed']} of {agreement['fails']['of']} fails")
    else:
        out.append("Judge's agreement with Ana on her held-out answers: not measured yet.")
    out.append(f"Waiting for Ana: {len(report['waiting'])} answer(s)")
    out.append(f"Result:          {'GREEN' if report['green'] else 'RED'}")
    return "\n".join(out)


def main(argv: list[str]) -> int:
    folder = argv[argv.index("--run") + 1] if "--run" in argv else REPLAY_DIR
    try:
        run = load_run(folder)
    except NotRecorded as error:
        print(f"The suite has nothing to mark: {error}", file=sys.stderr)
        return 2
    golden = load_golden()
    report = run_suite(golden, run, "--no-judge" not in argv, load_extract_checks())
    a = pathlib.Path(AGREEMENT_FILE)
    print(format_report(golden, report, json.loads(a.read_text(encoding="utf-8")) if a.is_file() else None))
    return 0 if report["green"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
