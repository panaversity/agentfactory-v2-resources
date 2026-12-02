# Lab 24 files

These files go with Lab 24 of The AI Agent Factory: the suite that speaks for Ana Morales on the answers she never reads, and the judge measured against her marks.

> **Not ready to run yet.** This kit was built from the lab's page with no API key, and no run is recorded yet. Every task's replay step needs a recording that is not here. The golden set, the schema and the worker's instructions are here, and each place a recording goes says what it will hold. Nothing in the kit is scripted or written by hand to stand in for a run.

- `brightline-ap/` is the repository at the end of Lab 23, with no git history, plus Lab 24's starting files. Task 1 starts its git history, with one first commit, "Start of Lab 24", and tags it `lab24-start`.
- `LAB.md` is a copy of the lab's steps.
- Each task's answer key is a separate download, linked from its task's "Check it now" in `LAB.md`, and is not in the zip. Open a key in a text editor only, never in the agent.

## What `brightline-ap/` adds for this lab

| Path | What |
| --- | --- |
| `data/golden/cases.yaml`, `labels.csv`, `threshold.yaml` | The golden set: 40 cases (25 AP questions and 15 invoice extractions), Ana's label for each, and the threshold, 39 of 40. Owned files. `data/golden/README.md` says what each column holds, and what is still a proposal |
| `data/golden/invoices/` | The text of the 15 invoices |
| `data/golden/marks.csv`, `data/golden/runs/` | Ana's marks, and the two recorded runs they are on. **Not recorded yet** |
| `src/extract/invoice-fields.ts` and its Python twin | 14.5's invoice schema, for an invoice read from text. Task 2 adds three fields |
| `prompts/ap-worker.v2.md`, `agents/ap-worker.md` | The worker's instructions, with the line that tells it to keep a rule's conditions |
| `tests/fixtures/eval/`, `judge/`, `broken-prompt/`, `new-case/`, `openai/` and `traces/failure-modes/` | Where the recordings go. **Not recorded yet**, except three bad judge replies written by hand for the parser's tests |
| `ports/ch24.md` | Your record: one line a task |
| `docs/chapter-24/` | The chapter's overview and concepts 24.1 to 24.10, as text for your coding agents |

## Install, and the offline tests

You need Node 22.22.0 or later, Python 3.12 or later with uv, git, the GitHub CLI, and the Claude Code, Codex and OpenCode apps, signed in. In `brightline-ap/`:

```text
npm ci
cd py && uv sync --locked
```

Then run the offline tests `brightline-ap/README.md` lists under "Evaluating the worker (Chapter 24)". None needs a key or a network: the type checks, `npm run test:hosted` (32), `npm run test:portal` (50), `npm run test:auth` (30), `npm run test:loop` and `npm run test:sdk` (32 and 15), `npm test` (4), and in Python `npm run test:hosted:py`, `npm run test:loop:py` and `npm run test:sdk:py` (7, 22 and 13).

## Replay, and live steps

Every task is written to replay recorded answers, with no key. Only a **Live step** calls a model, and you can skip every one. When the recordings are in:

- The worker's answers in the recordings come from Lab 22's SDK worker on the practice connector, with the instructions in `agents/ap-worker.md`. They do not come from the hosted worker, which no zip can ship.
- With no key, Tasks 3 and 4 replay the judge under the kit's own first rubric. You write your own rubric in those tasks, and only a live step tries it.

Today in the lab is Monday, April 12, 2027. The people and companies are invented. Your keys are made by you, in each platform's own console, and go only into `.secrets/`, which git ignores. The agent never reads them.

**Old numbers.** This lab's files use the book's own chapter number: `docs/chapter-24/` and `ports/ch24.md`. Labs 21 to 23 keep their earlier numbers, so Chapter 23's text is in `docs/chapter-22/`, and there is no `docs/chapter-23/`.
