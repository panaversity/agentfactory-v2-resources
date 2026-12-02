# Lab 26's reference end state

`brightline-ap/` is the repository as it stands after a reader finishes every task of Lab 26. Lab 27's kit starts from it. It is in no zip, and no learner sees it.

**It is a reference build, and it has not been run live.** It was written from the lab's page with no API key. No model was called, no session is recorded, and no person or agent has worked the tasks. It passes every offline check, and that is all it claims. Every figure a run must supply is blank, with TODO(run). Two files in it are scripted, and each says so: `traces/hosted-month-end-events.jsonl` and `tests/fixtures/compaction/empty-summary.json`. Friday's run, `traces/month-end-drift.jsonl`, is not here.

`python3 -I ../build_lab26.py end-state brightline-ap` rebuilds it: the kit, with `../solution/` laid over it.

## Every choice made here

Each is a proposal for the editor (`../NOTES.md`, R1 to R14), or follows a decision (E2, E3, E8 to E12).

| Choice | What was chosen |
| --- | --- |
| The review check (R6, R7) | `checkReview()` in `src/hosted/check-triage.ts`, plain code. It reads a run's events, takes the open invoices from every page of `list_open_invoices`, and returns one line for each invoice that fails. `npm run check:review` runs it on a trace, or on a review file with the tool results. Three fixtures in `tests/fixtures/review/`, made by script |
| The review's format (R6) | JSON: `{"review":[{"invoice","decision","reason"}]}`, the policy line inside the reason |
| The worker's instructions (E3) | `prompts/ap-worker.v3.md` adds "Every invoice that a review calls a problem carries its own policy line." `v4.md` adds two lines on the progress file. `agents/ap-worker.md` is built from version 4 |
| The memory tool (R9) | `src/loop/memory.ts` maps `/memories` to `data/memory/org_brightline/dave/`, which git ignores. It refuses a path that leaves the folder |
| `find_vendor` (E11, R8) | An optional input, `fields`. With none, the result is today's, byte for byte. In the practice connector and `tools/ap-tools.json` only |
| Clearing (R10) | `clear_tool_uses_20250919`: trigger 8,000, keep 3, clear at least 2,000, and the memory tool excluded. The trigger is below the session's size after the cut, about 14,000 tokens by `size`, which puts the first clearing at about turn 33. Both numbers are TODO(run) |
| Task 4's settings | `sessions/month-end.task-4.config.json`: the main file with the clearing left out and `find_vendor_fields: "none"`, so the loop sends each `find_vendor` call with no `fields` and the AP notes reach the 50,000 trigger again |
| The summary (R11) | By threshold at 50,000, with `prompts/month-end-summary.v1.md` as its instructions. Its cost is read from `usage.iterations`. A summary with no content is recorded, and the loop's own copy is kept |
| After a summary (R11) | The loop sends the progress file's text in the next user message. TODO(run): step 4's two runs decide this |
| The summary on demand | `src/loop/compaction.ts`: a request of its own with `compact-2026-09-04`, `stop_reason` read first, and the block swapped in for the messages it summarizes. The block's role in the next request is not verified |
| The subagent (R12) | `src/sdk/vendor-lookup.ts`: its own prompt, `find_vendor` only, one line a vendor. `src/sdk/month-end.ts` keeps `settingSources: []`. The parent's instructions for this run are `prompts/ap-worker.subagent.md`, not a new version |
| The session's settings (R13) | `sessions/month-end.config.json`: 80 turns, $1.00, prices empty |
| Twins | None in Python for this lab's code |

## The offline checks, as run on November 30, 2026

Clean: every `typecheck` script, `check:agent-config`, `agent:build -- --check`, and in Python `check:py` and the `typecheck:*:py` scripts.

| Command | Passed | Skipped, each waiting for a recording |
| --- | --- | --- |
| `npm run test:session` | 46 | |
| `npm run test:sdk` | 20 | |
| `npm run test:output` | 62 | 3 |
| `npm run test:port` | 10 | 1 |
| `npm run test:eval`, `test:portal`, `test:hosted`, `test:loop` | 61, 55, 32, 32 | |
| `npm test`, `test:auth`, `test:promptfoo` | 4, 30, 3 | |
| `npm run test:output:py` | 12 | 2 |
| `npm run test:eval:py`, `test:hosted:py`, `test:loop:py`, `test:sdk:py` | 11, 7, 22, 13 | |

`npm run replay -- traces/month-end-drift.jsonl` exits 2, and `npm run eval` exits 2: nothing is recorded.

## Not here

- Any recording: Friday's run, the runs of Tasks 2 to 5, the Codex and OpenCode rows.
- `fields` in the two staging connectors.
- The pull requests, the two reviews, and the tag `ch26`. Lab 27's builder makes the first commit.
- A real hosted session's events.
