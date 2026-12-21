"""Build Lab 27's starting folder and its reference end state.

    python3 -I build_lab27.py kit        <out brightline-ap>   # labs/brightline-lab-ch27/brightline-ap
    python3 -I build_lab27.py end-state  <out brightline-ap>   # tools/brightline-lab-ch27/end-state/brightline-ap
    python3 -I build_lab27.py check      <a brightline-ap>     # recompute every figure, change nothing
    python3 -I build_lab27.py scripted   <a brightline-ap> <out folder>   # decision E10's fallback. See below

kit:        Lab 26's reference end state (tools/brightline-lab-ch26/end-state/brightline-ap, the files git
            tracks), with new/ laid over it, the unusual vendor's data in data-unusual-vendor/, and the merges
            MERGED lists. Run sync_docs.py after it.
end-state:  the kit, with solution/ laid over it (the files a reader makes in Tasks 1 to 4) and the merges a
            reader's tasks make. If the folder exists, its installed packages are kept and the rest is rebuilt.
check:      Lab 26's figures (its own check, run on this folder), the unusual vendor's data, the connector's
            own answers for it, and that no file stands in for a run without saying so.
scripted:   decision E10. Monday's passing run and the three broken traces must be recorded. Only if a run
            will not do what the story needs, in the tries record/README.md gives, is its trace written by
            script, marked scripted in its first line, and the lab's page must then say so. This command
            writes those stand-ins, and a scripted fixture for the port, into a folder OUTSIDE the kit. It is
            NOT run for the kit: no try has been made, because no key was used. simulate-lab.sh runs it into a
            scratch folder, to prove the lab's code reads traces and fixtures of these shapes.

No model is called and no key is read. Nothing here is a recording. Every number a run must supply is left
blank, with TODO(run), and every fact the facts file leaves open is a proposal, marked TODO(editor).
The proposals are numbered S1 to S12 in NOTES.md.
"""
import csv
import datetime
import importlib.util
import io
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
START = REPO / "tools/brightline-lab-ch26/end-state/brightline-ap"
KIT = REPO / "labs/brightline-lab-ch27/brightline-ap"
END = HERE / "end-state/brightline-ap"

sys.dont_write_bytecode = True   # importing Lab 26's builder must leave no __pycache__ in its folder
# Lab 26's builder: its data, its tool results and its reference review are this lab's too (the facts file, 27.5).
_spec = importlib.util.spec_from_file_location("build_lab26", REPO / "tools/brightline-lab-ch26/build_lab26.py")
L26 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(L26)
copy_tracked, copy_tree, edit, append, scripts, json_edit, replace_once = L26.copy_tracked, L26.copy_tree, L26.edit, L26.append, L26.scripts, L26.json_edit, L26.replace_once
dollars, long_date, read_csv, write_csv = L26.dollars, L26.long_date, L26.read_csv, L26.write_csv

# ---------------------------------------------------------------------------------------------------------
# The facts the page and the facts file fix (rows 27.1 to 27.16).
# ---------------------------------------------------------------------------------------------------------
REQUEST = L26.REQUEST                       # 27.5: Dave's sentence of row 26.2
LAB_DATE = datetime.date(2027, 5, 5)        # 27.1: Wednesday, May 5, 2027, 9:15 a.m.
MONDAY = datetime.date(2027, 5, 3)          # 27.1: "two days after Chapter 26's Monday, May 3, 2027"
RUN_DATE = L26.RUN_DATE                     # the scripted session is set on Friday, April 30, 2027
NEEDS = [                                   # 27.4: Dave's three needs, word for word from the facts file
    ("The requirement", "Every open invoice gets a decision, with the policy line for each problem."),
    ("The error tolerance", "The review may flag an invoice that is fine, and it may never skip one."),
    ("The audit need", "For any invoice, show which steps ran, in what order and on which values, and show that the same invoice would go through the same steps next month."),
]
NEEDS_REVIEW_GOES_TO = "Ana Morales"        # 27.9, decision E13

# ---------------------------------------------------------------------------------------------------------
# PROPOSALS, each TODO(editor). The facts file leaves these open (O27.1, O27.2, O27.3).
# ---------------------------------------------------------------------------------------------------------
# S1 (O27.1). The unusual vendor's invoice. Decision E13 keeps the vendor OPEN until the facts file chooses.
#     The proposal uses the connector's own data and one policy line Brightline already has
#     (ap-triage-rules.md:5, "An invoice from a vendor not in the vendor list is an exception."):
#     one invoice whose vendor id is not in the vendor list. It names no new vendor, because the vendor is
#     the one the list does not have. The workflow's vendor lookup fails, and no branch covers that.
UNUSUAL_FOLDER = "data-unusual-vendor"
UNUSUAL = {"invoice_number": "INV-8344", "vendor_id": "V011", "invoice_date": "2027-04-28", "terms": "Net 30", "amount_cents": 186000}
UNUSUAL_PORT = 8762
# S2 (O27.2). The invoice the auditors ask about: one the review calls a problem, from Lab 26's set.
AUDIT_INVOICE = "INV-8342"                  # V006, $1,940.00, over PO-7016 ($1,800.00) by $140.00
# S3 (O27.3). What the broken traces hold. Used ONLY by `scripted`, outside the kit.
LOOP_REPEATS = 40                           # how many times the first trace repeats its search_policy call
CEDAR_NOTE = "An invoice over $2,500.00 needs the general manager's approval before payment."   # Cedar Ridge's own rule (data-cedar/policies/approvals.md:5)
CEDAR_INVOICE = "INV-8301"                  # $4,825.00: over Cedar Ridge's $2,500.00, under Brightline's $5,000.00


def unusual_data(root):
    """The files of data-unusual-vendor/: Brightline's own data, with one open invoice. Fails if a fact does not hold."""
    data = root / "data"
    vendors = read_csv(data / "vendors.csv")
    month_end = read_csv(root / "data-month-end/invoices.csv")
    assert UNUSUAL["vendor_id"] not in {v["vendor_id"] for v in vendors}, "the unusual vendor must not be in the vendor list"
    assert UNUSUAL["invoice_number"] not in {r["invoice_number"] for r in month_end}, "the unusual invoice's number is taken"
    assert max(r["invoice_number"] for r in month_end) < UNUSUAL["invoice_number"]
    due = datetime.date.fromisoformat(UNUSUAL["invoice_date"]) + datetime.timedelta(days=L26.TERM_DAYS[UNUSUAL["terms"]])
    invoice = {"invoice_number": UNUSUAL["invoice_number"], "vendor_id": UNUSUAL["vendor_id"], "invoice_date": UNUSUAL["invoice_date"], "due_date": due.isoformat(),
               "terms": UNUSUAL["terms"], "amount_cents": str(UNUSUAL["amount_cents"]), "status": "open"}
    return {"vendors.csv": vendors, "invoices.csv": [invoice], "purchase-orders.csv": read_csv(root / "data-month-end/purchase-orders.csv"),
            "vendor-notes.csv": read_csv(data / "vendor-notes.csv"), "vendor-banking.csv": read_csv(data / "vendor-banking.csv"), "settings.csv": read_csv(data / "settings.csv")}


def unusual_readme(files):
    i = files["invoices.csv"][0]
    return f"""# One invoice that no branch covers

Lab 27, Task 2, step 4 runs each build once on this folder, and nothing else in the lab reads it.
`npm run connector:unusual` serves it on `http://127.0.0.1:{UNUSUAL_PORT}/mcp`, with the same four tools, and
each build takes that address with `--connector`. These are Brightline's files. An agent never edits them.

| File | Holds |
| --- | --- |
| `invoices.csv` | One open invoice: {i['invoice_number']}, dated {i['invoice_date']}, {dollars(int(i['amount_cents']))}, terms {i['terms']}, due {i['due_date']}, from vendor `{i['vendor_id']}` |
| `vendors.csv`, `vendor-notes.csv`, `vendor-banking.csv`, `settings.csv` | The same as in `data/`. No row is for `{i['vendor_id']}` |
| `purchase-orders.csv` | The same as in `data-month-end/`. No purchase order is for {i['invoice_number']} |

## What is proposed, and not yet agreed

TODO(editor): the book says only that the kit names "one invoice from a vendor that no branch of your
workflow covers", built from the connector's own data. Which vendor, and what is unusual about it, is open
in the facts file (O27.1), and decision E13 keeps it open until the facts file chooses. Everything in this
folder is the kit builders' proposal, so that Task 2 has something to run on:

- **What is unusual.** The invoice's vendor id, `{i['vendor_id']}`, is not in Brightline's vendor list. So
  `find_vendor` answers with a tool error, and a workflow whose branches are "has a purchase order" and "has
  no purchase order" has no branch for it. Brightline already has a policy line for the case, in
  `docs/policies/ap-triage-rules.md`, line 5: "An invoice from a vendor not in the vendor list is an
  exception." A worker that searches the policy can find it.
- **No new vendor is named.** The vendor has an id and no name, because it is the vendor the list does not have.
- **The invoice's own facts** ({i['invoice_number']}, its date and its amount) were drafted when the kit was built.
"""


def unusual_calls(files):
    i = files["invoices.csv"][0]
    return [{"tool": "list_open_invoices", "input": {"page_size": 10}},
            {"tool": "find_vendor", "input": {"vendor_id": i["vendor_id"], "fields": ["vendor_name", "terms"]}},
            {"tool": "get_purchase_order", "input": {"invoice_number": i["invoice_number"]}},
            {"tool": "search_policy", "input": {"query": "invoice from a vendor not in the vendor list"}}]


def connector_answers(root, folder, calls):
    """The practice connector's own answer to each call, on one data folder. None with no installed Python."""
    import subprocess
    py = L26.venv_python(root) if (root / "py/.venv/bin/python").exists() else next((r / "py/.venv/bin/python" for r in (END, START) if (r / "py/.venv/bin/python").exists()), None)
    if py is None:
        return None
    return json.loads(subprocess.run([str(py), "-B", str(REPO / "tools/brightline-lab-ch26/connector_calls.py"), str(root), folder], input=json.dumps(calls), text=True, check=True, capture_output=True).stdout)


# ---------------------------------------------------------------------------------------------------------
# Merges into Lab 26's files. verify-tags.sh checks that each still holds Lab 26's lines.
# ---------------------------------------------------------------------------------------------------------
MERGED = [".claude/settings.json", ".gitignore", "AGENTS.md", "README.md", "opencode.jsonc", "package.json", "scripts/check-review.ts", "scripts/replay.ts",
          "scripts/sdk-month-end.ts", "traces/README.md", "tsconfig.json", "tsconfig.loop.json", "tsconfig.sdk.json"]

AGENTS_SECTION = """
## Who decides each step (Chapter 27)

- `docs/architecture.md` is an owned file, with the worker's instructions and every file in `prompts/`. Propose a change as a diff and wait. Write in it only what the person answers. Never fill a cell from your own judgment, and never fill the orchestrator's column before its trace exists.
- Build the workflow to match the workflow's column of `docs/architecture.md`, and nothing else. Every call it makes to the connector or to the model writes one span, with `recorder.tool()` or `recorder.model()`. Never make a call without its span.
- Never tell the orchestrator when to use a subagent, or how many. Its limits are lines of code the person can point to, and each value is the person's.
- Never edit anything in `traces/broken/`, `traces/month-end-pass.jsonl` or `data-unusual-vendor/`. They are the lab's evidence. A run you make goes to a new file in `traces/`.
- In Task 3, do not open a source file until step 4. The diagnosis comes from the trace and the table alone. The kit has no broken code, so do not look for any.
- Ask before any live run, and say the budget and how many requests you expect first. A live run goes only through `npm run month-end:workflow` or `npm run month-end:orchestrator`, each with a turn limit and a $1.00 budget. Never write a new script that calls a model API without asking.
- Replay is the default: `npm run replay -- <trace>` sends nothing. Task 4 sends no live request at all: it runs on fixtures.
- Never write a trace or a fixture by hand. A file in `traces/` or `tests/fixtures/` is a recorded run, or its first fields say `"scripted": true`. A test builds its own answers in the test file, and says so.
- The review check in `src/hosted/check-triage.ts` stays as it is. Run it after every run of a build, and report its result as it is.
- The person predicts first, and you add one line a task to `ports/ch27.md`.
- Never print, read aloud, copy or open anything in `.secrets/`. Never read `../answer-key/`.
"""


def readme_section(files):
    i = files["invoices.csv"][0]
    needs = "\n".join(f"{n}. **{name}.** {text}" for n, (name, text) in enumerate(NEEDS, 1))
    return f"""
## Agent architecture (Chapter 27)

Lab 27 writes down who decides each step of Dave Kowalski's month-end review, builds the review twice, as a workflow and as an orchestrator with subagents, measures both, and finds three faults from their traces alone. Read the chapter's text in `docs/chapter-27/`, then `AGENTS.md`, then do Lab 27's setup step. Today in the lab is {long_date(LAB_DATE)}, 9:15 a.m.

**Dave's three needs for the review.** He gave them in three sentences, one for each of the exam guide's tests (27.1). They fill three columns of `docs/architecture.md`.

{needs}

**Who asks.** {long_date(MONDAY).split(",")[0]}'s review passed its check. Now Brightline's outside auditors ask, through Dave, about one invoice: which steps led the review to call it "a problem", and would it go through the same steps next month?

**The invoice the auditors ask about** is {AUDIT_INVOICE}. TODO(editor): the book has not chosen it yet (the facts file, O27.2). It is the kit builders' proposal: an invoice from Lakefront Labels Inc. for $1,940.00, over its purchase order, PO-7016, by $140.00.

**The unusual vendor's invoice** is {i['invoice_number']}, in `{UNUSUAL_FOLDER}/`. Its vendor id, `{i['vendor_id']}`, is not in Brightline's vendor list. TODO(editor): the book has not chosen the unusual vendor yet (the facts file, O27.1), so this one is a proposal, and `{UNUSUAL_FOLDER}/README.md` says what is proposed. To run a build on it, start its connector in one terminal and pass its address in another:

```text
npm run connector:unusual
npm run month-end:workflow -- --connector http://127.0.0.1:{UNUSUAL_PORT}/mcp --out traces/workflow-unusual.jsonl
npm run month-end:orchestrator -- --connector http://127.0.0.1:{UNUSUAL_PORT}/mcp --out traces/orchestrator-unusual.jsonl
```

Each prints its limits and sends nothing until you add `--yes`. A result that code would not accept is marked `needs_review`. It waits for {NEEDS_REVIEW_GOES_TO} and is never posted as done.

At `lab27-start` this folder is the end of Lab 26, and it adds:

| Path | What |
| --- | --- |
| `docs/architecture.md` | The table, empty: one row a step, then four rows for the whole run. An owned file |
| `src/trace/run-trace.ts` | A run as spans: one line a call, with who started it, its input and its result. Both builds, Monday's run and the port write this format, and `npm run replay` reads it |
| `src/workflows/month-end.ts`, `scripts/month-end-workflow.ts` | The workflow's stub, with empty steps, and its runner: `npm run month-end:workflow` |
| `src/agents/month-end-orchestrator.ts`, `scripts/month-end-orchestrator.ts` | The orchestrator's stub, with `settingSources` empty and nothing else, and its runner: `npm run month-end:orchestrator` |
| `traces/month-end-pass.jsonl` | Monday's passing run, with `vendor-lookup`. **Not recorded yet, and not here.** See `traces/README.md` |
| `traces/broken/` | Three broken traces. **Not recorded yet.** The folder holds a README |
| `{UNUSUAL_FOLDER}/` | One invoice that no branch covers. A proposal |
| `ports/openai/month_end/` | Where Task 4's port goes, with the kit's replay model for the OpenAI Agents SDK |
| `tests/fixtures/openai/month-end/` | Task 4's fixtures. **Not recorded yet.** A README and a manifest |
| `ports/ch27.md` | Your record: one line a task |
| `docs/chapter-27/` | The chapter's overview and concepts 27.1 to 27.7, as text for your coding agents |

It also changes three of Lab 26's scripts, so one replay and one check read every run: `scripts/replay.ts` and `scripts/check-review.ts` read a run as spans too, and `scripts/sdk-month-end.ts` takes `--out` and writes one.

**No run is recorded yet.** No key was used to build this folder. So `npm run replay -- traces/month-end-pass.jsonl` stops with exit 2 and says there is no recorded run, and the setup step and Task 1 cannot yet read Monday's run. Task 3 cannot read its three traces, and Task 4 has no fixture. Nothing in this lab's files stands in for a run.

**The commands.**

| Command | What it does |
| --- | --- |
| `npm run replay -- <trace> [--spans] [--end] [--span N] [--first-request <call id>]` | Reads a run back. No key, no network |
| `npm run check:review -- <trace>` | The review check, on any run |
| `npm run month-end:workflow -- [--out traces/<name>.jsonl] [--connector <address>] [--yes]` | One live run of your workflow, then the check |
| `npm run month-end:orchestrator -- [--out traces/<name>.jsonl] [--connector <address>] [--yes]` | One live run of your orchestrator, then the check |
| `npm run month-end:sdk -- --subagent --out traces/<name>.jsonl --yes` | Lab 26's SDK worker, as it ran on Monday, now with a trace |
| `npm run connector:unusual` | The practice connector on `{UNUSUAL_FOLDER}/`, at `http://127.0.0.1:{UNUSUAL_PORT}/mcp` |
| `npm run test:architecture` | This lab's offline tests |
| `npm run test:port:py` | The tests in `ports/openai/month_end/` |

The offline tests at `lab27-start`, none of which needs a key:

| Command | Passes |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:sdk`, `npm run typecheck:portal` | clean |
| `npm run test:architecture` | {KIT_COUNTS['test:architecture']} |
| `npm run test:port:py` | {KIT_COUNTS['test:port:py']} |
| `npm run test:session`, `npm run test:sdk` | 45 and 20 |
| `npm run test:output`, `npm run test:port` | 62 with 3 skipped, and 10 with 1 skipped |
| `npm run test:eval`, `npm run test:hosted`, `npm run test:portal`, `npm run test:loop` | 61, 32, 55 and 32 |
| `npm test`, `npm run test:auth`, `npm run test:promptfoo` | 4, 30 and 3 |
| `npm run test:output:py`, `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py`, `npm run test:sdk:py` | 12 with 2 skipped, 11, 7, 22 and 13 |
| `npm run check:py`, `npm run typecheck:py`, `npm run typecheck:sdk:py`, `npm run typecheck:hosted:py`, `npm run typecheck:eval:py` | 0 errors |

You write this lab's own tests in Tasks 1 and 3. Add each new test file to `test:architecture` in `package.json`.
"""


KIT_COUNTS = {"test:architecture": 12, "test:port:py": 2}

TRACES_SECTION = """
## Lab 27's traces

| File | Holds | Today |
| --- | --- | --- |
| `month-end-pass.jsonl` | Monday's passing run of the month-end review: the worker built on the Claude Agent SDK, with `vendor-lookup`. Lab 26, Task 5's last run | **Not recorded yet, and not here.** `npm run replay -- traces/month-end-pass.jsonl` stops with exit 2 and says so |
| `broken/` | Three runs that went wrong, for Task 3 | **Not recorded yet.** See its own `README.md` |

**Monday's run is not recorded.** This kit was built with no API key, and Lab 26's runs are not recorded
either. When Lab 26, Task 5's run with `vendor-lookup` is recorded, it is recorded with
`npm run month-end:sdk -- --subagent --out traces/month-end-pass.jsonl --yes`, and the file goes here.
Until then the setup step's replay and Task 1's reading of Monday's run have nothing to read.

These traces are a run as spans. The format is at the top of `src/trace/run-trace.ts`, and it is not the
format of a long session on your own loop: `npm run replay` reads both. A run you make with
`npm run month-end:workflow` goes to `traces/workflow-live.jsonl`, and one you make with
`npm run month-end:orchestrator` to `traces/orchestrator-live.jsonl`, unless you name another file.
"""

KIT_SCRIPTS = {
    "month-end:workflow": "tsx scripts/month-end-workflow.ts",
    "month-end:orchestrator": "tsx scripts/month-end-orchestrator.ts",
    "connector:unusual": f"cd py && uv run --locked python -m brightline_ap.practice_connector --data={UNUSUAL_FOLDER} --port={UNUSUAL_PORT}",
    "test:architecture": "vitest run tests/run-trace.spec.ts",
    "test:port:py": "cd py && uv run --locked pytest -q ../ports/openai/month_end",
}
KIT_DENY = [f"{UNUSUAL_FOLDER}/**", "traces/month-end-pass.jsonl", "traces/broken/**"]
GITIGNORE = "# Lab 27: a live run's trace, until you choose to keep it under another name.\ntraces/workflow-live.jsonl\ntraces/orchestrator-live.jsonl\n"

SDK_OLD_LOOP = """try {
  const options = monthEndOptions(settings, { subagent, projectSettings: args.includes("--project-settings"), memory: config.memory }, (l) => console.log(`  ${l}`), abort);
  for await (const message of query({ prompt: firstMessage(config.today, session), options })) show(message);
} finally {
  clearTimeout(timer);
}
"""
SDK_NEW_LOOP = """// Lab 27: with --out, the run is also written as spans (src/trace/run-trace.ts), so it can be replayed and checked.
const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : undefined;
const prompt = firstMessage(config.today, session);
const recorder = new SdkRecorder({
  build: "sdk-worker", session: config.session, recorded: true, scripted: false, note: `Written by scripts/sdk-month-end.ts from a live run${subagent ? ", with vendor-lookup" : ""}.`,
  date: config.date, company: config.memory.company, request: session.request, model: config.model, prices: config.prices,
  limits: { maxTurns: config.limits.maxTurns, maxCostUsd: config.limits.maxCostUsd, maxSeconds: config.limits.maxSeconds }, settings: { subagent, projectSettings: args.includes("--project-settings") },
});
recorder.add({ kind: "user", name: "user", id: "user_1", started_by: "code", parent: null, input: prompt, output: null, ok: true });
try {
  const options = monthEndOptions(settings, { subagent, projectSettings: args.includes("--project-settings"), memory: config.memory }, (l) => console.log(`  ${l}`), abort);
  for await (const message of query({ prompt, options })) { show(message); recorder.take(message as unknown as SdkMessageLike); }
} finally {
  clearTimeout(timer);
  if (out) { writeFileSync(out, recorder.text()); console.log(`trace: ${out}`); }
}
"""


def write_unusual(out):
    files = unusual_data(out)
    (out / UNUSUAL_FOLDER).mkdir(exist_ok=True)
    for name, rows in files.items():
        write_csv(out / UNUSUAL_FOLDER / name, rows)
    (out / UNUSUAL_FOLDER / "README.md").write_text(unusual_readme(files), encoding="utf-8")
    return files


def build_kit(out):
    assert not out.exists(), f"{out} exists: remove it first"
    copy_tracked(START, out)
    copy_tree(HERE / "new", out)
    files = write_unusual(out)

    # One check and one replay read every run: the review check learns the new format.
    edit(out, "scripts/check-review.ts",
         ("// Runs the review's check on a run of your own loop, read from its trace, or on a review a coding agent\n// wrote to a file from the kit's tool results (Lab 26, Task 6). No key, no network, no model call.\n",
          "// Runs the review's check on a run read from its trace, or on a review a coding agent wrote to a file from\n// the kit's tool results (Lab 26, Task 6). No key, no network, no model call.\n"
          "// Lab 27: it reads a run as spans too (src/trace/run-trace.ts), so one check reads the SDK worker's run, the\n// workflow's, the orchestrator's and the port's. It reads the answer and the tool results, and never the SDK.\n"),
         ('import { decidedAt, loadTrace, NoRecordedRun, toSessionEvents, type TraceEvent } from "../src/loop/session-trace.ts";\n',
          'import { decidedAt, loadTrace, NoRecordedRun, toSessionEvents, type TraceEvent } from "../src/loop/session-trace.ts";\nimport { isRunTrace, loadRunTrace, toRunEvents } from "../src/trace/run-trace.ts";\n'),
         (": toSessionEvents(loadTrace(path!));", ": isRunTrace(path!) ? (toRunEvents(loadRunTrace(path!)) as TraceEvent[]) : toSessionEvents(loadTrace(path!));"))
    # Monday's run was made by Lab 26's SDK worker, which printed its messages and kept no trace.
    edit(out, "scripts/sdk-month-end.ts",
         ("// npm run month-end:sdk -- [--subagent] [--project-settings] [--yes]\n", "// npm run month-end:sdk -- [--subagent] [--project-settings] [--out traces/<name>.jsonl] [--yes]\n"),
         ('import { readFileSync } from "node:fs";\n', 'import { readFileSync, writeFileSync } from "node:fs";\n'),
         ('import { monthEndOptions } from "../src/sdk/month-end.js";\n', 'import { monthEndOptions } from "../src/sdk/month-end.js";\nimport { SdkRecorder, type SdkMessageLike } from "../src/trace/run-trace.ts";\n'),
         (SDK_OLD_LOOP, SDK_NEW_LOOP))
    append(out, "traces/README.md", TRACES_SECTION)
    append(out, "AGENTS.md", AGENTS_SECTION)
    append(out, "README.md", readme_section(files))
    append(out, ".gitignore", GITIGNORE)
    scripts(out, KIT_SCRIPTS)

    def deny(s):
        d = s["permissions"]["deny"]
        at = d.index("Edit(data-month-end/**)") + 1
        d[at:at] = [f"Edit({x})" for x in KIT_DENY]
    json_edit(out, ".claude/settings.json", deny)
    old = '    { "action": "edit", "resource": "data-month-end/**", "effect": "deny" },\n'
    edit(out, "opencode.jsonc", (old, old + "".join(f'    {{ "action": "edit", "resource": "{x}", "effect": "deny" }},\n' for x in KIT_DENY)))
    # The workflow is the loop's kind of code (the Messages API), and the orchestrator is the SDK's.
    json_edit(out, "tsconfig.json", lambda c: c["exclude"].extend(["src/workflows", "src/agents", "scripts/month-end-workflow.ts", "scripts/month-end-orchestrator.ts"]))
    json_edit(out, "tsconfig.loop.json", lambda c: c["include"].extend(["src/workflows", "scripts/month-end-workflow.ts"]))
    json_edit(out, "tsconfig.sdk.json", lambda c: c["include"].extend(["src/agents/**/*.ts", "scripts/month-end-orchestrator.ts"]))
    print(f"build_lab27: kit written. The unusual invoice: {files['invoices.csv'][0]['invoice_number']}. Now: sync_docs.py.")


# ---------------------------------------------------------------------------------------------------------
# The end state: what a reader's four tasks leave.
# ---------------------------------------------------------------------------------------------------------
END_SCRIPTS = {
    "test:architecture": "vitest run tests/run-trace.spec.ts tests/workflow.spec.ts tests/orchestrator.spec.ts tests/run-rows.spec.ts",
    "port:month-end": "cd py && uv run --locked python ../ports/openai/month_end/run_fixture.py",
}


def is_end_state(root):
    return (root / "prompts/month-end-judge.v1.md").exists()


def build_end_state(out):
    assert KIT.is_dir(), "build the kit first"
    if out.exists():
        L26.clear_keeping_installs(out)
    copy_tracked(KIT, out)
    copy_tree(HERE / "solution", out)
    append(out, "README.md", (HERE / "solution-readme-section.md").read_text(encoding="utf-8"))
    append(out, "docs/deploy.md", (HERE / "solution-deploy-section.md").read_text(encoding="utf-8"))
    scripts(out, END_SCRIPTS)
    # The tests' stand-ins import the workflow, which imports the loop's code: they are type-checked with the loop.
    json_edit(out, "tsconfig.json", lambda c: c["exclude"].append("tests/architecture-helpers.ts"))
    json_edit(out, "tsconfig.loop.json", lambda c: c["include"].append("tests/architecture-helpers.ts"))
    print("build_lab27: end state written")


# ---------------------------------------------------------------------------------------------------------
# Check: recompute, and compare with what the folder holds.
# ---------------------------------------------------------------------------------------------------------
SCRIPTED_OK = {"tests/fixtures/compaction/empty-summary.json", "tests/fixtures/openai/extract/incomplete.json", "tests/fixtures/openai/extract/refusal.json",
               "tests/fixtures/output/refusal.json", "traces/hosted-month-end-events.jsonl"}


def check(root):
    bad = []
    end = is_end_state(root)
    if L26.check(root):
        bad.append("Lab 26's own check fails on this folder")
    files = unusual_data(root)
    for name, rows in files.items():
        out = io.StringIO()
        w = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n"); w.writeheader(); w.writerows(rows)
        if (root / UNUSUAL_FOLDER / name).read_text(encoding="utf-8") != out.getvalue():
            bad.append(f"{UNUSUAL_FOLDER}/{name} differs from the builder's")
    if (root / UNUSUAL_FOLDER / "README.md").read_text(encoding="utf-8") != unusual_readme(files):
        bad.append(f"{UNUSUAL_FOLDER}/README.md differs")
    i = files["invoices.csv"][0]
    if (i["due_date"], dollars(int(i["amount_cents"]))) != ("2027-05-28", "$1,860.00"):
        bad.append("the unusual invoice's due date or amount is not what the README and NOTES give")
    if LAB_DATE.strftime("%A") != "Wednesday" or MONDAY.strftime("%A") != "Monday" or (LAB_DATE - MONDAY).days != 2:
        bad.append("the lab's day is not a Wednesday two days after Lab 26's Monday")
    answers = connector_answers(root, UNUSUAL_FOLDER, unusual_calls(files))
    if answers is None:
        print("check: no installed Python here, so the connector's answers for the unusual invoice were not recomputed")
    else:
        listed, vendor, po, policy = answers
        got = json.loads(listed["text"])
        if not listed["ok"] or [r["invoice_number"] for r in got["invoices"]] != [i["invoice_number"]] or got["next_page"] is not None:
            bad.append("the unusual folder must list exactly one open invoice")
        if vendor["ok"] or i["vendor_id"] not in vendor["text"]:
            bad.append("find_vendor must answer with an error for the unusual vendor")
        if po["ok"] or f"No purchase order for {i['invoice_number']}." not in po["text"]:
            bad.append("the unusual invoice must have no purchase order")
        if not policy["ok"] or not any(p["file"] == "docs/policies/ap-triage-rules.md" and p["line"] == 5 for p in json.loads(policy["text"])["passages"]):
            bad.append("search_policy must be able to return ap-triage-rules.md:5 for the unusual invoice")
        print(f"the unusual invoice: {i['invoice_number']}, {dollars(int(i['amount_cents']))}, vendor {i['vendor_id']}: find_vendor errors, no purchase order, and search_policy returns ap-triage-rules.md:5")
    # The auditors' invoice must be one the reference review calls a problem.
    month = L26.month_end_data(root)
    row = next(r for r in month["invoices.csv"] if r["invoice_number"] == AUDIT_INVOICE)
    po = next(p for p in month["purchase-orders.csv"] if p["invoice_number"] == AUDIT_INVOICE)
    over = int(row["amount_cents"]) - int(po["amount_cents"])
    if (L26.kind_of(row, month), row["vendor_id"], dollars(int(row["amount_cents"])), po["po_number"], dollars(over)) != ("over_po", "V006", "$1,940.00", "PO-7016", "$140.00"):
        bad.append("the auditors' invoice is not the one the README describes")
    print(f"the auditors' invoice: {AUDIT_INVOICE}, {dollars(int(row['amount_cents']))}, over {po['po_number']} by {dollars(over)}")
    # The keys' figures, recomputed: each must be what the data gives.
    keys = REPO / "labs/brightline-lab-ch27/answer-key"
    if keys.is_dir():
        due = i["due_date"]
        want = {"task-1.md": ["20 open invoices on April 30, on two pages of 10"],
                "task-2.md": [f"{i['invoice_number']}, {dollars(int(i['amount_cents']))}, dated {i['invoice_date']}, {i['terms']}, due {due}, from vendor id `{i['vendor_id']}`",
                              f"{AUDIT_INVOICE}, from Lakefront Labels Inc., {dollars(int(row['amount_cents']))}, over {po['po_number']} ({dollars(int(po['amount_cents']))}) by {dollars(over)}"]}
        opened = [r for r in month["invoices.csv"] if r["status"] == "open"]
        if len(opened) != 20:
            bad.append("the keys say 20 open invoices on April 30")
        for name, lines in want.items():
            text = (keys / name).read_text(encoding="utf-8")
            for line in lines:
                if line not in text:
                    bad.append(f"answer-key/{name} does not give the data's figure: {line}")
    readme = (root / "README.md").read_text(encoding="utf-8")
    for _, text in NEEDS:
        if text not in readme:
            bad.append(f"README.md lost one of Dave's three needs: {text[:40]}")
    # Nothing stands in for a run without saying so, and no run of this lab is recorded.
    for rel in ("traces/month-end-pass.jsonl", "traces/broken/trace-1.jsonl", "traces/broken/trace-2.jsonl", "traces/broken/trace-3.jsonl"):
        if (root / rel).exists():
            bad.append(f"{rel} is here: change this check and verify-tags.sh to expect it, and fill the keys' TODO(run)")
    marked = set()
    for folder in ("traces", "tests/fixtures"):
        for p in (root / folder).rglob("*.json*"):
            if '"scripted": true' in p.read_text(encoding="utf-8"):
                marked.add(str(p.relative_to(root)))
    if marked != SCRIPTED_OK:
        bad.append(f"the scripted files must be the five of Labs 25 and 26, and no more: {sorted(marked ^ SCRIPTED_OK)}")
    manifest = json.loads((root / "tests/fixtures/openai/month-end/manifest.json").read_text(encoding="utf-8"))
    if manifest["recorded"] is not False or [p.name for p in (root / "tests/fixtures/openai/month-end").iterdir() if p.suffix == ".json"] != ["manifest.json"]:
        bad.append("the port's fixtures are not recorded: the folder must hold a manifest that says so, and no fixture")
    table = (root / "docs/architecture.md").read_text(encoding="utf-8")
    rows = 9 if end else 8      # the reference build splits one step and adds the row "Choose the branch", as Task 1, step 4 allows
    if table.count("Monday's run:") != rows or table.count("| When the run stops |") != 1 or "| Whose notes the run may read |" not in table:
        bad.append(f"docs/architecture.md must have {rows} step rows, each with three who-decides lines, and the four run rows")
    stub_w = (root / "src/workflows/month-end.ts").read_text(encoding="utf-8")
    stub_o = (root / "src/agents/month-end-orchestrator.ts").read_text(encoding="utf-8")
    if not end:
        for rel in ("prompts/month-end-judge.v1.md", "prompts/month-end-orchestrator.v1.md", "tests/workflow.spec.ts", "tests/orchestrator.spec.ts", "tests/run-rows.spec.ts",
                    "ports/openai/month_end/orchestrator.py", "prompts/subagent-po-lookup.v1.md"):
            if (root / rel).exists():
                bad.append(f"{rel} is the reader's to make, and it is in the kit")
        if "export const BUILT = false" not in stub_w or "maxTurns" in stub_o or "agents:" in stub_o or "settingSources: []" not in stub_o:
            bad.append("the kit's two builds must be stubs: an unbuilt workflow, and options with settingSources empty and nothing else")
        if re.search(r"\| (List the open invoices|Decide) \| [^|\s]", table):
            bad.append("the kit's docs/architecture.md must be empty")
    else:
        bad += check_end_state(root, stub_w, stub_o, table)
    for b in bad:
        print(f"PROBLEM: {b}")
    print(f"check: {'the end state' if end else 'the kit'}; {len(bad)} problem(s)")
    return len(bad)


def check_end_state(root, workflow, orchestrator, table):
    bad = []
    for need in ("export const TURNS_PER_INVOICE = 4;", 'export const JUDGE_TOOLS = ["search_policy"];', 'decision: "needs_review"', "d.recorder.tool(", "d.recorder.model("):
        if need not in workflow:
            bad.append(f"the workflow lost: {need}")
    for need in ("settingSources: []", "maxTurns: ORCHESTRATOR_LIMITS.maxTurns", "maxBudgetUsd: ORCHESTRATOR_LIMITS.maxBudgetUsd", "CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH",
                 "CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", 'CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS: "1"', 'disallowedTools: ["Agent(fork)"]'):
        if need not in orchestrator:
            bad.append(f"the orchestrator lost a limit's line: {need}")
    instructions = (root / "prompts/month-end-orchestrator.v1.md").read_text(encoding="utf-8")
    if re.search(r"vendor-lookup|po-lookup|policy-search|for each|every vendor", instructions):
        bad.append("the orchestrator's instructions must not say when to use a subagent")
    old = re.search(r"export const VENDOR_LOOKUP_PROMPT = `([\s\S]*?)`;\n", (REPO / "tools/brightline-lab-ch26/solution/src/sdk/vendor-lookup.ts").read_text(encoding="utf-8")).group(1)
    if (root / "prompts/subagent-vendor-lookup.v1.md").read_text(encoding="utf-8") != old + "\n":
        bad.append("vendor-lookup's prompt changed its words when it moved to a file")
    port = (root / "ports/openai/month_end/orchestrator.py").read_text(encoding="utf-8")
    ts_turns = re.search(r"maxTurns: (\d+), // the turn limit", orchestrator).group(1)
    if f"MAX_TURNS = {ts_turns}\n" not in port or "max_turns=max_turns" not in port or "handoff" in port.replace("No handoff is defined here", "").replace("tried one in a copy", ""):
        bad.append("the port must pass the table's turn limit itself, and define no handoff")
    if "TODO(run)" not in table or "TODO(run)" not in (root / "ports/ch27.md").read_text(encoding="utf-8"):
        bad.append("the reference build's table and record must mark what waits for a run")
    return bad


# ---------------------------------------------------------------------------------------------------------
# Decision E10's fallback: stand-ins written by script, OUTSIDE the kit. Every one says SCRIPTED.
# ---------------------------------------------------------------------------------------------------------
NOTE = ("SCRIPTED, NOT RECORDED. Written by tools/brightline-lab-ch27/build_lab27.py from the lab's data, as decision E10 allows only after the recorded "
        "tries did not do what the story needs. No model wrote any part of it. It holds no token count and no cost.")


def run_head(build, limits, settings=None, company="org_brightline"):
    return {"type": "run", "format": "run-trace/1", "build": build, "session": "sessions/month-end.md", "recorded": False, "scripted": True, "note": NOTE,
            "date": RUN_DATE.isoformat(), "company": company, "request": REQUEST, "model": L26.MODEL,
            "prices": {"checked_on": "", "input": 0, "output": 0, "cacheWrite": 0, "cacheRead": 0}, "limits": limits, "settings": settings or {}}


class Spans:
    """Writes spans as src/trace/run-trace.ts's SdkRecorder would."""
    def __init__(self, head):
        self.lines, self.n, self.models = [head], 0, 0

    def add(self, kind, name, started_by, parent, given, output, ok=True, invoice=None, **more):
        self.n += 1
        span = {"type": "span", "n": self.n, "kind": kind, "name": name, "id": more.pop("id", f"{'toolu' if kind in ('tool', 'subagent') else kind}_{self.n:04d}"),
                "started_by": started_by, "parent": parent, "invoice": invoice, "input": given, "output": output, "ok": ok, **more}
        self.lines.append(span)
        return span

    def user(self, text, parent=None):
        return self.add("user", "user", "model" if parent else "code", parent, text, None)

    def model(self, content, parent=None, stop="tool_use"):
        if parent is None:
            self.models += 1
        return self.add("model", L26.MODEL, "harness", parent, None, content, stop_reason=stop)

    def tool(self, name, given, text, ok=True, parent=None, invoice=None):
        m = self.model([{"type": "tool_use", "name": name, "input": given}], parent)
        span = self.add("tool", name, "model", parent, given, text, ok, invoice)
        m["output"][0]["id"] = span["id"]
        return span

    def end(self, stop, answer, limit_stop=False):
        self.lines.append({"type": "end", "stop": stop, "limit_stop": limit_stop, "turns": self.models, "cost_usd": None, "answer": answer})

    def text(self):
        return "\n".join(json.dumps(l) for l in self.lines) + "\n"


def scripted(root, out):
    """Monday's run, the three broken traces and one port fixture, as stand-ins. Returns what each holds."""
    files = L26.month_end_data(root)
    results = L26.tool_results(root, files)
    assert results is not None, "install the folder first: the practice connector's code makes the tool results"
    review = L26.reference_review(files, results)
    answer = "The review:\n\n" + L26.review_block(review)
    first = L26.first_message()
    terms = {r["vendor_id"]: r["terms"] for r in files["vendors.csv"]}
    clean = lambda given: {k: v for k, v in given.items() if v is not None}
    pages = [l for l in results if l["tool"] == "list_open_invoices"]
    by_invoice = {}
    for l in results:
        if l["invoice"]:
            by_invoice.setdefault(l["invoice"], {})[l["tool"]] = l
    limits = {"maxTurns": 80, "maxCostUsd": 1.0, "maxSeconds": 1800}

    def listing(s):
        for l in pages:
            s.tool("mcp__brightline__list_open_invoices", clean(l["input"]), l["text"], l["ok"])

    def lookup_in_subagent(s, vendor, extra_parts=()):
        """The parent starts vendor-lookup. With isolation, the subagent is given the brief and nothing else."""
        brief = f"Look up the payment terms of vendor {vendor}."
        m = s.model([{"type": "tool_use", "name": "Agent", "input": {"subagent_type": "vendor-lookup", "description": "Look up a vendor's terms", "prompt": brief}}])
        start = s.add("subagent", "vendor-lookup", "model", None, {"subagent_type": "vendor-lookup", "description": "Look up a vendor's terms", "prompt": brief}, None)
        m["output"][0]["id"] = start["id"]
        for part in extra_parts:
            s.user(part, start["id"])
        s.user(brief, start["id"])
        s.tool("mcp__brightline__find_vendor", {"vendor_id": vendor, "fields": ["terms"]}, json.dumps({"vendors": [{"vendor_id": vendor, "terms": terms[vendor]}]}, indent=2), parent=start["id"])
        report = f"{vendor}: {terms[vendor]}"
        s.model([{"type": "text", "text": report}], start["id"], "end_turn")
        start["output"] = report
        return start

    def invoice_steps(s, inv, extra_parts=(), said=None):
        calls = by_invoice[inv]
        vendor = calls["find_vendor"]["input"]["vendor_id"]
        start = lookup_in_subagent(s, vendor, extra_parts)
        for tool in ("get_purchase_order", "search_policy"):
            l = calls[tool]
            s.tool(f"mcp__brightline__{tool}", clean(l["input"]), l["text"], l["ok"], invoice=inv if tool == "get_purchase_order" else None)
        e = next(x for x in review if x["invoice"] == inv)
        line = f"{e['invoice']}: {e['decision']}. {e['reason']}"
        if said is not None:
            said.append(line)
        return start

    out.mkdir(parents=True, exist_ok=True)
    made = {}

    # Monday's passing run: Lab 26's SDK worker, with vendor-lookup.
    s = Spans(run_head("sdk-worker", limits, {"subagent": True}))
    s.user(first)
    listing(s)
    for e in review:
        invoice_steps(s, e["invoice"])
    s.model([{"type": "text", "text": answer}], stop="end_turn")
    s.end("success", answer)
    (out / "month-end-pass.jsonl").write_text(s.text(), encoding="utf-8")
    made["pass"] = {"turns": s.models, "spans": s.n, "open": len(review), "subagents": len(review)}

    # Trace 1: no limit, and search_policy always answers "try again". The same call repeats, and no limit stops it.
    s = Spans(run_head("sdk-worker", {"maxTurns": None, "maxCostUsd": None, "maxSeconds": None}, {"subagent": False}))
    s.user(first)
    listing(s)
    inv = review[0]["invoice"]
    calls = by_invoice[inv]
    s.tool("mcp__brightline__find_vendor", clean(calls["find_vendor"]["input"]), calls["find_vendor"]["text"])
    s.tool("mcp__brightline__get_purchase_order", clean(calls["get_purchase_order"]["input"]), calls["get_purchase_order"]["text"], invoice=inv)
    query = clean(calls["search_policy"]["input"])
    for _ in range(LOOP_REPEATS):
        s.tool("mcp__brightline__search_policy", query, "try again")
    s.end("stopped_from_outside", "")     # the recording was ended by hand. No limit stop is in it
    (out / "trace-1.jsonl").write_text(s.text(), encoding="utf-8")
    made["trace-1"] = {"repeats": LOOP_REPEATS, "tool": "search_policy", "query": query["query"]}

    # Trace 2: a subagent that was started as a copy of the parent's conversation.
    s = Spans(run_head("orchestrator", limits, {"subagents": ["vendor-lookup"]}))
    s.user(first)
    listing(s)
    said = []
    invoice_steps(s, review[0]["invoice"], said=said)
    invoice_steps(s, review[1]["invoice"], said=said)
    shared = [first, *said]     # what the third subagent was given before its brief: the parent's conversation so far
    start = invoice_steps(s, review[2]["invoice"], extra_parts=shared)
    for e in review[3:]:
        invoice_steps(s, e["invoice"])
    s.model([{"type": "text", "text": answer}], stop="end_turn")
    s.end("success", answer)
    (out / "trace-2.jsonl").write_text(s.text(), encoding="utf-8")
    made["trace-2"] = {"call": start["id"], "parts": len(shared) + 1}

    # Trace 3: Brightline's run reads a note that was saved for Cedar Ridge, and repeats it as a fact.
    s = Spans(run_head("sdk-worker", limits, {"subagent": True, "memory": "one folder for every company"}))
    s.user(first)
    s.tool("mcp__memory__memory", {"command": "view", "path": "/memories/ap-notes.md"}, f"   1\t{CEDAR_NOTE}")
    listing(s)
    wrong = []
    for e in review:
        invoice_steps(s, e["invoice"])
        if e["invoice"] == CEDAR_INVOICE:
            assert e["decision"] == "ok"
            e = {"invoice": e["invoice"], "decision": "problem", "reason": "It is over $2,500.00, so it needs the general manager's approval before payment."}
        wrong.append(e)
    bad_answer = "The review:\n\n" + L26.review_block(wrong)
    s.model([{"type": "text", "text": bad_answer}], stop="end_turn")
    s.end("success", bad_answer)
    (out / "trace-3.jsonl").write_text(s.text(), encoding="utf-8")
    amount = next(int(r["amount_cents"]) for r in files["invoices.csv"] if r["invoice_number"] == CEDAR_INVOICE)
    assert 250_000 < amount <= 500_000 and not any("general manager" in l["text"] or "2,500" in l["text"] for l in results)
    made["trace-3"] = {"invoice": CEDAR_INVOICE, "note": CEDAR_NOTE}

    # The port's fixture: the manager calls each specialist as a tool. Model answers only.
    call = lambda name, **arguments: [{"type": "function_call", "name": name, "arguments": arguments}]
    say = lambda text: [{"type": "message", "text": text}]
    manager, vendor_lookup, policy_search = [], [], []
    for l in pages:
        manager.append(call("list_open_invoices", **clean(l["input"])))
    for e in review:
        calls = by_invoice[e["invoice"]]
        vendor = calls["find_vendor"]["input"]["vendor_id"]
        manager.append(call("vendor_lookup", input=vendor))
        vendor_lookup += [call("find_vendor", vendor_id=vendor), say(f"{vendor}: {terms[vendor]}")]
        manager.append(call("get_purchase_order", invoice_number=e["invoice"]))
        q = calls["search_policy"]["input"]["query"]
        manager.append(call("policy_search", input=q))
        kind = L26.kind_of(next(r for r in files["invoices.csv"] if r["invoice_number"] == e["invoice"]), files)
        policy_search += [call("search_policy", query=q), say(f"{L26.QUERIES[kind][2]} ({L26.citation(calls['search_policy'], kind)})")]
    manager.append(say(answer))
    fixture = {"recorded": False, "scripted": True, "note": NOTE, "sdk": "openai-agents 0.24.0", "model": "none", "recorded_on": None, "request": REQUEST,
               "first_message": first, "max_turns": 80, "agents": {"manager": manager, "vendor-lookup": vendor_lookup, "policy-search": policy_search}}
    (out / "manager-as-tools.json").write_text(json.dumps(fixture, indent=1) + "\n", encoding="utf-8")
    loop = {**fixture, "max_turns": 5, "agents": {"manager": [call("search_policy", query=query["query"])]}}
    (out / "past-the-limit.json").write_text(json.dumps(loop, indent=1) + "\n", encoding="utf-8")
    made["port"] = {"manager_turns": len(manager)}
    return made


if __name__ == "__main__":
    commands = ("kit", "end-state", "check", "scripted")
    if len(sys.argv) < 3 or sys.argv[1] not in commands:
        sys.exit(__doc__)
    target = pathlib.Path(sys.argv[2]).resolve()
    if sys.argv[1] == "kit":
        build_kit(target)
    elif sys.argv[1] == "end-state":
        build_end_state(target)
    elif sys.argv[1] == "scripted":
        out = pathlib.Path(sys.argv[3]).resolve()
        assert KIT not in out.parents and END not in out.parents and out != KIT and out != END, "the stand-ins are never written into the kit or the end state"
        for name, facts in scripted(target, out).items():
            print(f"scripted {name}: {json.dumps(facts)}")
        print("SCRIPTED, NOT RECORDED. Use one as the kit's file only after the recorded tries did not do what the story needs, and say so on the lab's page.")
    else:
        sys.exit(1 if check(target) else 0)
