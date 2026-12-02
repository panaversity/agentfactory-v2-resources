# Lab 27: how the kit is built, and what is still open

Built on November 30, 2026, from the book's lab page (`knowledge/building-ai-workers/agent-architecture/lab.md`, a draft), the facts file's Chapter 27 section and the build plan's section 4. No key was used, no model was called, and **no run is recorded**, here or in Labs 24 to 26. Lab 27 adds no scripted file to the kit: the five scripted files it holds are Lab 25's three and Lab 26's two, each marked. Monday's run (`traces/month-end-pass.jsonl`), the three broken traces and Task 4's three fixtures are in neither the kit nor the end state, because no try was made (E10).

## Files here

| File | What it does |
| --- | --- |
| `build_lab27.py` | `kit`, `end-state`, `check` and `scripted`. Lays `new/` over Lab 26's end state, makes `data-unusual-vendor/`, and every merge. It reuses Lab 26's builder for the April 30 data and its tool results. `check` runs Lab 26's check, recomputes the unusual invoice and the auditors' invoice, asks the practice connector's own code what it answers for the unusual invoice, and fails on any trace or fixture of this lab in the kit, and on a file that stands in for a run without saying so. `scripted` writes E10's stand-ins into a folder outside the kit |
| `sync_docs.py` | Writes `docs/chapter-27/` from the book's pages |
| `new/` | Files laid over Lab 26's end state to make the kit |
| `solution/`, `solution-readme-section.md`, `solution-deploy-section.md` | What a reader makes in Tasks 1 to 4, laid over the kit to make the end state |
| `record/README.md` | How each recording will be made |
| `simulate-lab.sh` | A reader's setup step on the built zip, then every offline check, then the stand-ins read by the kit's own code, outside the kit |
| `verify-tags.sh` | Is `lab27-start` Lab 26's end state plus the kit |
| `keys_follow_page.py` | Carries a changed sentence of the page into the key that quotes it |
| `end-state/` | The reference end state. In no zip |

To rebuild: remove `labs/brightline-lab-ch27/brightline-ap`, then `python3 -I build_lab27.py kit ../../labs/brightline-lab-ch27/brightline-ap`, `python3 -I sync_docs.py <the book's chapter folder> ../../labs/brightline-lab-ch27/brightline-ap`, `python3 -I build_lab27.py end-state end-state/brightline-ap`, `python3 -I sync_docs.py <the book's chapter folder> end-state/brightline-ap`, then `check` on both (it needs an installed `py/.venv` in the folder, or in Lab 26's or this end state).

## Decisions followed

E2 (the end state is here, outside every zip), E3 (one rules file: the orchestrator reads the newest `prompts/ap-worker.v<N>.md`, version 4, and adds `prompts/month-end-orchestrator.v1.md`; no new version is made), E10 (each trace is recorded in up to three tries, and scripted only after that: nothing is scripted yet), E12 (the setup step has no key), E13 (`needs_review` goes to Ana Morales, and the review check passes it because it has an entry; the unusual vendor stays a proposal), E14 (whose access the workflow's code uses, and what holds its $1.00, stay open: the reference build's choices are marked TODO(editor)), E15 (the port is Python in `ports/openai/`, practice, and no fifth task).

## Proposals, each TODO(editor)

- **S1 (O27.1).** The unusual vendor's invoice: INV-8344, vendor id `V011`, which is in no vendor list, dated 2027-04-28, $1,860.00, Net 30, due 2027-05-28, no purchase order. It names no new vendor. `find_vendor` errors, so a workflow whose branches are "has a purchase order" and "has none" has no branch for it. Brightline already has the line for it: `docs/policies/ap-triage-rules.md:5`, "An invoice from a vendor not in the vendor list is an exception." It is in `data-unusual-vendor/` (Lab 26's data otherwise), served by `npm run connector:unusual` on port 8762.
- **S2 (O27.2).** The invoice the auditors ask about: INV-8342, Lakefront Labels Inc. (V006), $1,940.00, over PO-7016 ($1,800.00) by $140.00. Lab 26's reference review calls it a problem.
- **S3 (O27.3).** The three broken traces are `traces/broken/trace-1.jsonl`, `trace-2.jsonl` and `trace-3.jsonl`: names that say nothing of the fault. What each should hold, as the `scripted` stand-ins hold it: (1) the SDK worker with no limit, the practice connector's `search_policy` answering "try again", the same call repeated (40 times in the stand-in; the recorded count is TODO(run)), and the run stopped from outside, so no limit stop; (2) an orchestrator whose third `vendor-lookup` received the parent's first message and two decisions before its brief; (3) a memory folder shared by every company, holding Cedar Ridge's own rule as a note, "An invoice over $2,500.00 needs the general manager's approval before payment." (`data-cedar/policies/approvals.md:5`), so Brightline's INV-8301 ($4,825.00) is called a problem with no Brightline tool result behind it. This is not section 10.3's planted vendor note (C27.3).
- **S4.** One trace format for every build, `run-trace/1` (`src/trace/run-trace.ts`): a run line, one span a call with its input, its output and who started it (`code`, `model` or `harness`), and an end line. `npm run replay` and `npm run check:review` read it beside Lab 26's session trace. Lab 26's `scripts/sdk-month-end.ts` gains `--out`, so Monday's run can be recorded as spans.
- **S5.** Names: `npm run month-end:workflow`, `npm run month-end:orchestrator`, `npm run connector:unusual`, `npm run test:architecture`, `npm run test:port:py`, and in the end state `npm run port:month-end`; `scripts/month-end-workflow.ts` and `scripts/month-end-orchestrator.ts`; `data-unusual-vendor/`.
- **S6.** The port's folder is `ports/openai/month_end/` (a Python package name), on `openai-agents` 0.24.0, which `py/pyproject.toml` already pins. The kit ships `replay_model.py`, a model that answers from a fixture and keeps every request, with two tests. Task 4's fixtures go in `tests/fixtures/openai/month-end/`: `manager-as-tools.json`, `one-handoff.json`, `past-the-limit.json`. A fixture holds the model's answers only, so the first request a specialist received is read from the SDK's own run, which the kit's test shows works.
- **S7.** The reference workflow's split: code lists every page, takes the invoices in the order of their numbers, makes both lookups by id, and chooses the branch from their results (a row the split adds, "Choose the branch", as Task 1, step 4 allows). The model's step is one conversation for one invoice, with `search_policy` its only tool, at most 4 model calls, and one prompt for each branch (`prompts/month-end-judge.v1.md`, `month-end-judge-no-po.v1.md`). An invoice no branch covers, an answer that is not the step's JSON, and a step that reaches its 4 calls are each `needs_review`, waiting for Ana Morales.
- **S8 (O27.5).** The reference orchestrator: three subagents, `vendor-lookup` (Lab 26's prompt, word for word, moved to `prompts/subagent-vendor-lookup.v1.md`), `po-lookup` and `policy-search`, each with one tool, its own prompt file, 6 turns, and `background: false`. Limits, each one line: 60 turns, $1.00, depth 1, 2 at once, `CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS=1`, `disallowedTools: ["Agent(fork)"]`. Its instructions add two lines: wait for a report before a decision that depends on it, and copy a reported policy line exactly. They never say when to use a subagent.
- **S9 (O27.4, E14).** The workflow calls the connector with the builder's test token for the practice connector, as `npm run month-end` does, and its $1.00 is held by the loop's own `RunMeter`, from `sessions/month-end.config.json` (80 requests, $1.00, 1,800 seconds). Both are the reference build's choice until the editor decides.
- **S10.** Task 3's three tests, in `tests/run-rows.spec.ts`: the workflow ends at its turn limit and at its budget with a limit stop; the workflow's step for one invoice holds nothing of another's, and the orchestrator denies forks; a run for `org_brightline` never reads `org_cedar`'s memory folder, by any path.
- **S11.** The kit's `docs/architecture.md` template: eight step rows, the six columns with "who decides" three times, the four run rows, and the sections Task 2 fills.
- **S12.** The workflow and the orchestrator each refuse to start while they are the kit's stub, and the evidence files (`traces/month-end-pass.jsonl`, `traces/broken/`, `data-unusual-vendor/`) are denied to the agents' edits in `.claude/settings.json` and `opencode.jsonc`.

## Not settled

1. Unverified against a live run, each TODO(run): whether `tools: ["Agent"]` with `disallowedTools: ["Agent(fork)"]` lets the pinned Agent SDK start the defined subagents and denies a fork; whether `background: false` and the instructions' line make the orchestrator wait for each report (O27.7); whether a subagent's turns count against the parent's 60 (O27.7); whether the three environment variables are read from `options.env`.
2. The workflow's 4 calls for one invoice and the orchestrator's 60 turns are guesses until a run: Lab 26's whole session needed 63 turns for 20 invoices with the worker doing every lookup itself.
3. With `--connector` pointing at the unusual folder, each build reviews that one invoice only: the README says so. A run on the 20 invoices plus INV-8344 would need a folder of its own.
4. The page's second broken trace is "a subagent built on purpose to share the parent's context". The SDK's own way to do that is a fork, which the reference orchestrator denies, so recording 3 needs a copy that allows it.
5. No Python twin of the workflow, the orchestrator or `src/trace/run-trace.ts`. The port is Python and writes the same trace format.
6. `ports/openai/month_end/` is not under any pyright config: `npm run check:py` does not type-check it.

## What the book's page needs

1. Say that no run is recorded yet, so the setup step's replay, Task 1, step 1, and all of Task 3 have nothing to read, and Task 4 has no fixture: each of those commands stops with exit 2.
2. Name what the kit ships, so the first OPEN can go: `traces/broken/trace-1.jsonl` to `trace-3.jsonl`, `tests/fixtures/openai/month-end/` (not `tests/fixtures/openai/`, which holds Lab 24's and Lab 25's), the port's folder `ports/openai/month_end/`, `data-unusual-vendor/`, and the commands `npm run month-end:workflow`, `npm run month-end:orchestrator`, `npm run connector:unusual`, `npm run test:architecture`, `npm run test:port:py`.
3. The first OPEN names `sessions/month-end.md`, `src/sdk/`, `src/hosted/check-triage.ts` and `src/loop/memory.ts` as proposed: all four are in Lab 26's end state, so they can lose "proposed".
4. Task 1, step 1: the replay's step names come from the trace, and the kit's `docs/architecture.md` lists eight steps. "List the open invoices ... check" matches.
5. Task 2, step 4: say that the unusual vendor's invoice is run on its own connector, `npm run connector:unusual`, with `--connector` (S1, Not settled 3).
6. Task 4, "Where": "the port's folder in the kit" is `ports/openai/month_end/`; and step 6's "Delete the copy" stands.
7. The OPEN comments on the unusual vendor, the auditors' invoice and the broken traces can quote S1, S2 and S3 as the kit's proposals once the editor agrees, and Task 4's OPEN can say the kit's test shows a fixture can show the first request (S6).
8. The OPEN comments on Task 4's status (practice) and the OpenCode task can take E15.
