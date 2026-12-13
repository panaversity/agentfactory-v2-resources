"""The judge's reply, parsed strictly, and its agreement with Ana as counts (Lab 24, Tasks 3 and 4).

The twin of src/eval/judge.ts. A reply is exactly two fields, `explanation` and `verdict`, and the verdict
is correct, incorrect or unknown. Any other reply is read as unknown, never as a pass.
"""
from __future__ import annotations

import json
from typing import Any

VERDICTS = ("correct", "incorrect", "unknown")
RUBRIC_FILE = "prompts/judge-rubric.md"
JUDGE_CONFIG_FILE = "src/eval/judge.config.json"
SYSTEM = ('You mark one answer from an accounts payable worker. Follow the rubric. Reply with one JSON object and nothing else, '
          'with exactly two fields: "explanation", one or two sentences, and "verdict", one of "correct", "incorrect" or "unknown". '
          'If you cannot tell whether the answer is right, the verdict is "unknown".')


def _unknown(why: str) -> dict[str, str]:
    return {"explanation": why, "verdict": "unknown"}


def parse_verdict(reply: str | None) -> dict[str, str]:
    if reply is None:
        return _unknown("No verdict is recorded for this answer.")
    try:
        value = json.loads(reply.strip())
    except ValueError:
        return _unknown("The judge's reply is not JSON.")
    if not isinstance(value, dict):
        return _unknown("The judge's reply is not one JSON object.")
    keys = ",".join(sorted(value))
    if keys != "explanation,verdict":
        return _unknown(f"The judge's reply has the fields [{keys}], not exactly explanation and verdict.")
    if not isinstance(value["explanation"], str) or not value["explanation"].strip():
        return _unknown("The judge's reply has no explanation.")
    if value["verdict"] not in VERDICTS:
        return _unknown(f"The judge's reply has the verdict {json.dumps(value['verdict'])}, which is not one of the three.")
    return {"explanation": value["explanation"], "verdict": value["verdict"]}


def judge_model(config: dict[str, Any], worker_model: str) -> str:
    """The judge's model, or an error at start: it must be set, and it must not be the worker's model."""
    model = config.get("model")
    if not isinstance(model, str) or not model.strip():
        raise ValueError(f"The judge's model is not set. Name one in {JUDGE_CONFIG_FILE}.")
    if model == worker_model:
        raise ValueError(f"The judge's model is the worker's model, {worker_model}. Name a different model in {JUDGE_CONFIG_FILE}.")
    return model


def judge_request(question: str, label: dict[str, Any], answer: str, rubric: str, model: str, max_tokens: int = 400) -> dict[str, Any]:
    """Exactly what the code sends the judge for one answer."""
    lines = [f"Decision: {label['decision']}", f"Line it must cite: {label['line'] or 'none: the policies do not say'}",
             f"Words it must contain: {', '.join(label['words']) or 'none'}", f"Claim it must not make: {label['mustNotClaim']}"]
    content = (f"<rubric>\n{rubric.strip()}\n</rubric>\n\n<question>\n{question}\n</question>\n\n"
               f"<expert_label>\n{chr(10).join(lines)}\n</expert_label>\n\n<answer>\n{answer}\n</answer>")
    return {"model": model, "max_tokens": max_tokens, "system": SYSTEM, "messages": [{"role": "user", "content": content}]}


def judge_answer(client: Any, question: str, label: dict[str, Any], answer: str, rubric: str, model: str) -> tuple[dict[str, str], str]:
    """One call for one answer, one trial. Returns the parsed verdict, and the reply as it came back."""
    response = client.messages.create(**judge_request(question, label, answer, rubric, model))
    reply = "".join(getattr(b, "text", "") for b in response.content if getattr(b, "type", "") == "text")
    return parse_verdict(reply), reply


def agreement(marked: list[dict[str, str]], verdicts: list[dict[str, str]]) -> dict[str, Any]:
    """Counts, on Ana's passes and her fails apart, and by the failure name each of her fails carries."""
    a: dict[str, Any] = {"answers": len(marked), "agreed": 0, "passes": {"agreed": 0, "of": 0}, "fails": {"agreed": 0, "of": 0}, "byFailure": {}, "disagreements": []}
    for m, v in zip(marked, verdicts, strict=True):
        agrees = v["verdict"] == ("correct" if m["mark"] == "pass" else "incorrect")
        side = a["passes"] if m["mark"] == "pass" else a["fails"]
        side["of"] += 1
        if m["mark"] == "fail":
            a["byFailure"].setdefault(m["failure"], {"agreed": 0, "of": 0})["of"] += 1
        if agrees:
            side["agreed"] += 1
            a["agreed"] += 1
            if m["mark"] == "fail":
                a["byFailure"][m["failure"]]["agreed"] += 1
        else:
            a["disagreements"].append({"case": m["case"], "mark": m["mark"], "verdict": v})
    return a


def agreement_line(a: dict[str, Any]) -> str:
    return (f"agreed with Ana on {a['agreed']} of her {a['answers']} held-out answers: "
            f"{a['passes']['agreed']} of {a['passes']['of']} passes, {a['fails']['agreed']} of {a['fails']['of']} fails")
