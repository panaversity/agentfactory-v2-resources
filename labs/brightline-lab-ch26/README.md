# Lab 26 files

These files go with Lab 26 of The AI Agent Factory: a check by code for the month-end review, the reading of Friday's run, a home outside the window for the rule and for the state of the work, and then the cuts, one at a time, with the same check after each.

> **Not ready to run yet.** This kit was built from the lab's page with no API key, and no run is recorded yet, here or in Labs 24 and 25. Friday's run, `traces/month-end-drift.jsonl`, is not in the kit, so the setup step's replay and the readings of Tasks 1 and 2 have nothing to read yet. Two files are scripted, written by a script or by hand from the response shapes Anthropic documents, and each says so in its own first fields. Nothing else in the kit stands in for a run.

- `brightline-ap/` is the repository at the end of Lab 25, with no git history, plus Lab 26's starting files. The setup step starts its git history, with one first commit, "Start from the end of Chapter 25", and tags it `lab26-start`.
- `LAB.md` is a copy of the lab's steps.
- Each task's answer key is a separate download, linked from its task's "Check it now" in `LAB.md`, and is not in the zip. Open a key in a text editor only, never in the agent.

## What `brightline-ap/` adds for this lab

| Path | What |
| --- | --- |
| `sessions/month-end.md` | The scripted session: Dave Kowalski's request, word for word, and the same steps each time |
| `sessions/month-end.config.json` | The session's own limits: 80 turns, $1.00, the pinned model, and the summary's trigger. Its prices are empty until you fill them in |
| `sessions/month-end-tool-results.jsonl` | Every tool result of the scripted session, made by the practice connector's own code, with no model call. Task 6 replays from it |
| `data-month-end/` | Brightline's AP data on Friday, April 30, 2027: 20 open invoices, and long AP notes on each vendor. `data/` is unchanged |
| `src/loop/session.ts`, `scripts/month-end.ts` | Your loop for a long session, as it ran on Friday: a summary by threshold, and a trace of every request |
| `src/loop/session-trace.ts`, `scripts/replay.ts` | Reading a trace back, with no model call |
| `traces/hosted-month-end-events.jsonl` | A hosted session's events. **Scripted**, and its first line says so |
| `tests/fixtures/compaction/empty-summary.json` | A response whose summary block has no content. **Scripted**, and it says so |
| `traces/month-end-drift.jsonl` | Friday's run. **Not recorded yet, and not here** |
| `ports/ch26.md` | Your record: one line a task |
| `docs/chapter-26/` | The chapter's overview and concepts 26.1 to 26.8, as text for your coding agents |

From Lab 25 it keeps everything: the golden set, the gates, and the worker's instructions, whose newest version is `prompts/ap-worker.v2.md`. You add the next versions in Task 2.

## Install, and the offline tests

You need Node 22.22.0 or later, Python 3.12 or later with uv, git, the GitHub CLI, and the Claude Code, Codex and OpenCode apps, signed in. In `brightline-ap/`:

```text
npm ci
cd py && uv sync --locked
```

Then run the offline tests `brightline-ap/README.md` lists under "Context engineering for long-running agents (Chapter 26)". None needs a key or a network: the type checks, `npm run test:session` (15), `npm run test:output` (62) and `npm run test:port` (10), `npm run test:eval` (61), `npm run test:hosted` (32), `npm run test:portal` (55), `npm run test:auth` (30), `npm run test:loop` and `npm run test:sdk` (32 and 15), `npm test` (4), `npm run test:promptfoo` (3), and in Python `npm run test:output:py`, `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py` and `npm run test:sdk:py` (12, 11, 7, 22 and 13).

The tests you write in Tasks 1 to 5 go into `npm run test:session`: add each new test file to that script in `package.json`.

## Replay, and live steps

`npm run replay -- <trace>` reads a run back from its trace, with no key and no network. Until Friday's run is recorded, `npm run replay -- traces/month-end-drift.jsonl` stops with exit 2 and says there is no recorded run.

A live step is one session: `npm run month-end`. It needs `npm run connector:month-end` running in another terminal, your staging key in `.secrets/anthropic.env`, and the prices filled in `sessions/month-end.config.json`. It prints its budget, $1.00, and its turn limit, and sends nothing until you add `--yes`. Tasks 2 to 5 make at least one live run each. You can skip a live step and read the task with the chapter.

Today in the lab is Monday, May 3, 2027, and the run you read is of Friday, April 30, 2027. The people and companies are invented. Your keys are made by you, in each platform's own console, and go only into `.secrets/`, which git ignores. The agent never reads them.

**Old numbers.** This lab's files use the book's own chapter number: `docs/chapter-26/` and `ports/ch26.md`. Labs 21 to 23 keep their earlier numbers, so Chapter 23's text is in `docs/chapter-22/`, and there is no `docs/chapter-23/`.
