# Lab 27's reference end state

`brightline-ap/` is the repository as it stands after a reader finishes every task of Lab 27. The next lab starts from it. It is in no zip, and no learner sees it.

**It is a reference build, and it has not been run live.** It was written from the lab's page with no API key. No model was called, no run is recorded, and no person or agent has worked the tasks. It passes every offline check, and that is all it claims. Every figure a run must supply is blank, with TODO(run), in `docs/architecture.md` and `ports/ch27.md`. Monday's run, the three broken traces and Task 4's three fixtures are not here. Lab 27 adds no scripted file: the five scripted files here are Lab 25's three and Lab 26's two, each marked.

`python3 -I ../build_lab27.py end-state brightline-ap`, then `python3 -I ../sync_docs.py <the book's chapter folder> brightline-ap`, rebuilds it: the kit, with `../solution/` laid over it.

## Every choice made here

Each is a proposal for the editor (`../NOTES.md`, S1 to S12), or follows a decision (E2, E3, E10, E12 to E15).

| Choice | What was chosen |
| --- | --- |
| The table (S7, S11) | `docs/architecture.md` with the workflow's column filled, a ninth step row, "Choose the branch", split from the lookups, and the four run rows for both builds. Monday's column and the orchestrator's column are TODO(run): both come from traces |
| The workflow (S7) | `src/workflows/month-end.ts`. Code: list every page, take the invoices in the order of their numbers, `find_vendor` and `get_purchase_order` by id, choose the branch. The model: one conversation for one invoice, `search_policy` its only tool, at most 4 model calls, one prompt for each branch. One span a call |
| `needs_review` (E13) | For an invoice no branch covers (with no model call), an answer that is not the step's JSON, and a step that reaches its 4 calls. The reason names Ana Morales. The review check passes it, because it has an entry |
| The workflow's access and budget (S9, E14) | The builder's test token for the practice connector, and `RunMeter` with `sessions/month-end.config.json`: 80 requests, $1.00, 1,800 seconds. TODO(editor) |
| The orchestrator (S8) | `src/agents/month-end-orchestrator.ts`: `vendor-lookup`, `po-lookup`, `policy-search`, each with one tool, its own prompt file, 6 turns and `background: false`. `ORCHESTRATOR_LIMITS`: 60 turns, $1.00, depth 1, 2 at once. The built-in subagent off and `Agent(fork)` denied. `settingSources: []` |
| Its instructions (E3) | The newest `prompts/ap-worker.v4.md`, then the two lines of `prompts/month-end-orchestrator.v1.md`: wait for a report, copy a reported line exactly. Nothing says when to use a subagent |
| `vendor-lookup`'s prompt | Moved from `src/sdk/vendor-lookup.ts` to `prompts/subagent-vendor-lookup.v1.md`, word for word, so the port reads the same words |
| Task 3's tests (S10) | `tests/run-rows.spec.ts`: the turn limit and the budget end the workflow with a limit stop; one invoice's step holds nothing of another's, and forks are denied; a Brightline run never reads Cedar Ridge's memory folder |
| The port (S6, E15) | `ports/openai/month_end/orchestrator.py`: one manager with the four read tools and each specialist as a tool (`Agent.as_tool`), `max_turns` passed on every run (60, and 6 for each specialist), `MaxTurnsExceeded` recorded as a limit stop, the run written as spans. `run_fixture.py` runs it on a fixture (`npm run port:month-end`). No handoff is defined |
| Twins | None in Python for this lab's TypeScript code |
| The record | `ports/ch27.md` says, task by task, what the reference build holds and what waits for a run. Its port table's dates and results are TODO(run) |

## The offline checks, as run on November 30, 2026

Clean: every `typecheck` script, `check:agent-config`, and in Python `check:py` and the `typecheck:*:py` scripts. `python3 -I ../build_lab27.py check brightline-ap`: 0 problems.

| Command | Passed | Skipped, each waiting for a recording |
| --- | --- | --- |
| `npm run test:architecture` | 38 | |
| `npm run test:port:py` | 7 | |
| `npm run test:session`, `test:sdk` | 45, 20 | |
| `npm run test:output` | 62 | 3 |
| `npm run test:port` | 10 | 1 |
| `npm run test:eval`, `test:hosted`, `test:portal`, `test:loop` | 61, 32, 55, 32 | |
| `npm test`, `test:auth`, `test:promptfoo` | 4, 30, 3 | |
| `npm run test:output:py` | 12 | 2 |
| `npm run test:eval:py`, `test:hosted:py`, `test:loop:py`, `test:sdk:py` | 11, 7, 22, 13 | |

`npm run replay -- traces/month-end-pass.jsonl` and `npm run port:month-end` each exit 2: nothing is recorded.

## Not here

- Any recording: Monday's run, the three broken traces, the six build runs of Tasks 1 and 2, the three port fixtures (`../record/README.md`).
- Every cost, turn count and token count.
- The pull request, the two reviews, and the tag `ch27`.
