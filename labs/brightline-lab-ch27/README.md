# Lab 27 files

These files go with Lab 27 of The AI Agent Factory: a table of who decides each step of Dave Kowalski's month-end review, the review built twice, as a workflow and as an orchestrator with subagents, both measured on the same invoices, three faults found from their traces alone, and the orchestrator ported to the OpenAI Agents SDK.

> **Not ready to run yet.** This kit was built from the lab's page with no API key, and no run is recorded yet, here or in Labs 24 to 26. Monday's run, `traces/month-end-pass.jsonl`, is not in the kit, so the setup step's replay and Task 1's reading of Monday's run have nothing to read yet. The three broken traces of Task 3 and the three fixtures of Task 4 are not recorded either. Lab 27 adds no scripted file. Nothing in the kit stands in for a run.

- `brightline-ap/` is the repository at the end of Lab 26, with no git history, plus Lab 27's starting files. The setup step starts its git history, with one first commit, "Start from the end of Chapter 26", and tags it `lab27-start`.
- `LAB.md` is a copy of the lab's steps.
- Each task's answer key is a separate download, linked from its task's "Check it now" in `LAB.md`, and is not in the zip. Open a key in a text editor only, never in the agent.

## What `brightline-ap/` adds for this lab

| Path | What |
| --- | --- |
| `README.md`, "Agent architecture (Chapter 27)" | Dave's three needs for the review, the invoice the auditors ask about, and the unusual vendor's invoice with how to run it |
| `docs/architecture.md` | The table, empty: one row a step, then four rows for the whole run. An owned file |
| `src/trace/run-trace.ts` | A run as spans: one line a call, with who started it, its input and its result. `npm run replay` and `npm run check:review` read it |
| `src/workflows/month-end.ts`, `scripts/month-end-workflow.ts` | The workflow's stub, with empty steps and its spans, and its runner: `npm run month-end:workflow` |
| `src/agents/month-end-orchestrator.ts`, `scripts/month-end-orchestrator.ts` | The orchestrator's stub, with `settingSources` empty and nothing else, and its runner: `npm run month-end:orchestrator` |
| `data-unusual-vendor/` | One invoice that no branch of a workflow covers, and `npm run connector:unusual` to serve it. A proposal, and its `README.md` says so |
| `traces/month-end-pass.jsonl` | Monday's passing run. **Not recorded yet, and not here** |
| `traces/broken/` | Three broken traces for Task 3. **Not recorded yet.** The folder holds a README |
| `ports/openai/month_end/` | Where Task 4's port goes, with the kit's replay model for the OpenAI Agents SDK and its two tests |
| `tests/fixtures/openai/month-end/` | Task 4's fixtures. **Not recorded yet.** A README and a manifest |
| `ports/ch27.md` | Your record: one line a task |
| `docs/chapter-27/` | The chapter's overview and concepts 27.1 to 27.7, as text for your coding agents |

From Lab 26 it keeps everything: the month-end session and its data, the review check, the memory handler, `vendor-lookup`, and the worker's instructions, whose newest version is `prompts/ap-worker.v4.md`. The kit ships no broken code.

## Install, and the offline tests

You need Node 22.22.0 or later, Python 3.12 or later with uv, git, the GitHub CLI, and the Claude Code and Codex apps, signed in. In `brightline-ap/`:

```text
npm ci
cd py && uv sync --locked
```

Then run the offline tests `brightline-ap/README.md` lists under "Agent architecture (Chapter 27)". None needs a key or a network: the type checks, `npm run test:architecture` (12) and `npm run test:port:py` (2), which are this lab's, then the earlier labs' tests, `npm run test:session` (45), `npm run test:sdk` (20), `npm run test:output` (62) and `npm run test:port` (10), `npm run test:eval` (61), `npm run test:hosted` (32), `npm run test:portal` (55), `npm run test:loop` (32), `npm test` (4), `npm run test:auth` (30), `npm run test:promptfoo` (3), and in Python `npm run test:output:py`, `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py` and `npm run test:sdk:py` (12, 11, 7, 22 and 13).

The tests you write in Tasks 1 and 3 go into `npm run test:architecture`: add each new test file to that script in `package.json`. The port's tests, in Task 4, go in `ports/openai/month_end/`, where `npm run test:port:py` finds them.

## Replay, and live steps

`npm run replay -- <trace>` reads a run back from its trace, with no key and no network. Until Monday's run is recorded, `npm run replay -- traces/month-end-pass.jsonl` stops with exit 2 and says there is no recorded run. So does each trace in `traces/broken/`.

A live step is one run of a build: `npm run month-end:workflow` or `npm run month-end:orchestrator`. Each needs `npm run connector:month-end` running in another terminal, your staging key in `.secrets/anthropic.env`, and the prices filled in `sessions/month-end.config.json`. Each prints its limits and its $1.00 budget, and sends nothing until you add `--yes`. Each refuses to start while its build is still the kit's stub. Tasks 1 and 2 make at least six live runs. Task 4 sends no live request. You can skip a live step and read the task with the chapter.

Today in the lab is Wednesday, May 5, 2027, and the runs review the invoices of Friday, April 30, 2027. The people and companies are invented. Your keys are made by you, in each platform's own console, and go only into `.secrets/`, which git ignores. The agent never reads them.

**Old numbers.** This lab's files use the book's own chapter number: `docs/chapter-27/` and `ports/ch27.md`. Labs 21 to 23 keep their earlier numbers, so Chapter 23's text is in `docs/chapter-22/`, and there is no `docs/chapter-23/`.
