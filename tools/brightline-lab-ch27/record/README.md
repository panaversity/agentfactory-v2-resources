# Recording Lab 27's runs

Nothing is recorded yet. This folder says how each recording will be made, once an `ANTHROPIC_API_KEY` is in the environment and the editor has said yes. No try has been made, so nothing is scripted under decision E10.

Never write a recording by hand. A file that must be scripted says `"scripted": true` and "SCRIPTED, NOT RECORDED" in its own first lines, as `python3 -I ../build_lab27.py scripted` writes them. `build_lab27.py check` fails on a trace that says neither, and on any trace of this lab in the kit before the keys are filled.

Every run is on the practice connector (`npm run connector:month-end`, or `npm run connector:unusual` for the unusual vendor's invoice), with the key in `.secrets/anthropic.env` and the prices in `sessions/month-end.config.json` filled from the pricing page, with the date. Each command sends nothing without `--yes`. Each run of the review has a $1.00 budget. No cost is known yet: TODO(run).

| # | Recording | Where it runs | Goes to | Command | Tries |
| --- | --- | --- | --- | --- | --- |
| 1 | Monday's passing run: Lab 26, Task 5's run with `vendor-lookup` | Lab 26's end state, with this lab's change to `scripts/sdk-month-end.ts` (the kit has it) | `traces/month-end-pass.jsonl`, in the kit | `npm run month-end:sdk -- --subagent --out traces/month-end-pass.jsonl --yes`, then `npm run check:review -- traces/month-end-pass.jsonl`. It must pass | Up to 3 |
| 2 | The first broken trace: no limit, and `search_policy` always answering "try again" | A copy of the SDK worker with `maxTurns` and `maxBudgetUsd` removed, and the practice connector started with `PRACTICE_BROKEN=search_policy` | `traces/broken/trace-1.jsonl` | `npm run month-end:sdk -- --out traces/broken/trace-1.jsonl --yes`, stopped from outside (Ctrl-C) once one call has repeated. The recorder keeps the spans made so far, and the file then has no limit stop | Up to 3 |
| 3 | The second: a subagent built on purpose to share the parent's conversation | A copy of the orchestrator whose subagent is started as a fork | `traces/broken/trace-2.jsonl` | `npm run month-end:orchestrator -- --out traces/broken/trace-2.jsonl --yes` | Up to 3 |
| 4 | The third: a note saved for Cedar Ridge, in a memory folder shared by every company | A copy of the SDK worker whose memory handler serves one folder for all companies, with Cedar Ridge's note in it | `traces/broken/trace-3.jsonl` | `npm run month-end:sdk -- --subagent --out traces/broken/trace-3.jsonl --yes` | Up to 3 |
| 5, 6 | Task 1: one run of each build | The end state | The keys, `ports/ch27.md` | `npm run month-end:workflow -- --out traces/workflow-1.jsonl --yes`, `npm run month-end:orchestrator -- --out traces/orchestrator-1.jsonl --yes` | 1 each |
| 7, 8 | Task 2: the second run of each build | The end state | The keys | The same, to `-2.jsonl` | 1 each |
| 9, 10 | Task 2: each build on the unusual vendor's invoice | The end state, with `npm run connector:unusual` | The keys | Each command with `--connector http://127.0.0.1:8762/mcp` | 1 each |
| 11 to 13 | Task 4: three runs on the OpenAI Agents SDK, `openai-agents` 0.24.0 | The end state's port, with a live OpenAI model in place of `ReplayModel` and the answers saved | `tests/fixtures/openai/month-end/manager-as-tools.json`, `one-handoff.json`, `past-the-limit.json`, and `manifest.json` set to `"recorded": true` | Not built as a command: the port takes any model by agent name (`build_manager`), so a recorder is a short script that keeps each response's output items | 1 each |

The copies for recordings 2 to 4 are made for the recording only and are never shipped: the kit ships no broken code (the build plan, 4.2). The broken copies' code is not in this repository.

After the recordings:

1. Read each with `npm run replay` and the review check. If a broken run will not fail as the story needs in three tries, write its stand-in with `python3 -I ../build_lab27.py scripted <the kit> <a scratch folder>`, copy the one file in, and tell the editor, so the page can say so (E10).
2. Put the four traces and the three fixtures in the kit. Change `verify-tags.sh` and `build_lab27.py check`, which today fail if any of them is there.
3. Replace every TODO(run) in the keys, in the end state's `docs/architecture.md` and in its `ports/ch27.md` with the recorded value.
4. Settle `NOTES.md`, "Not settled", from what the runs show.
