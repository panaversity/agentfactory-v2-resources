"""npm run port:month-end -- --fixture <fixture.json> [--out <trace.jsonl>]

Runs the port on one fixture, with no key and no network, and writes the run as spans. Then
`npm run check:review -- <trace.jsonl>` runs the review check on the port's answer.
Exit 2: the fixture is not recorded yet. It never prints a made-up number.
"""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
from typing import Any

from orchestrator import MAX_TURNS, ROOT, SPECIALISTS, RunRecord, build_manager, run_head, run_review
from replay_model import NotRecorded, ReplayModel, RequestLog, load_fixture


def results_from(path: Path):
    """Answers a connector call from the kit's own tool results, which the practice connector's code made."""
    lines = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    known = {(r["tool"], json.dumps({k: v for k, v in r["input"].items() if v is not None}, sort_keys=True)): (r["ok"], r["text"]) for r in lines if r.get("tool")}

    def call(name: str, given: dict[str, Any]) -> tuple[bool, str]:
        found = known.get((name, json.dumps(given, sort_keys=True)))
        return found if found else (False, f"The tool results file holds no call of {name} with {json.dumps(given)}.")
    return call


def main(argv: list[str]) -> int:
    def value(name: str, default: str | None = None) -> str | None:
        return argv[argv.index(f"--{name}") + 1] if f"--{name}" in argv else default
    fixture_path = value("fixture", str(ROOT / "tests/fixtures/openai/month-end/manager-as-tools.json"))
    try:
        fixture = load_fixture(fixture_path)  # type: ignore[arg-type]
    except NotRecorded as error:
        print(f"{error} No recorded run: nothing to run the port on. See tests/fixtures/openai/month-end/README.md.", file=sys.stderr)
        return 2
    log = RequestLog()
    max_turns = int(fixture.get("max_turns", MAX_TURNS))
    record = RunRecord(run_head(fixture["request"], fixture.get("model", "unknown"), max_turns, fixture.get("note", ""), bool(fixture.get("scripted")), bool(fixture.get("recorded"))))
    models = {name: ReplayModel(name, fixture["agents"][name], log) for name in ["manager", *SPECIALISTS] if name in fixture["agents"]}
    for name in SPECIALISTS:  # a specialist the fixture never calls still needs a model object
        models.setdefault(name, ReplayModel(name, [[{"type": "message", "text": "no answer in the fixture"}]], log))
    manager = build_manager(models, results_from(ROOT / "sessions/month-end-tool-results.jsonl"), record)
    asyncio.run(run_review(manager, fixture["first_message"], record, max_turns))
    assert record.end is not None
    out = value("out")
    if out:
        Path(out).write_text(record.text(), encoding="utf-8")
    note = "SCRIPTED, NOT RECORDED. " if fixture.get("scripted") else ""
    print(f"{note}stop: {record.end['stop']}{' (a limit stop)' if record.end['limit_stop'] else ''} | turns: {record.end['turns']} | tool calls: {len(record.spans)}{' | trace: ' + out if out else ''}")
    for name in SPECIALISTS:
        if log.of(name):
            first = log.first(name)
            print(f"first request of {name}: {json.dumps(first.input)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
