# Lab 25 files

These files go with Lab 25 of The AI Agent Factory: the one red case fixed with one sentence and the whole suite, and then a schema, a check on each value and three gates between the model's answer and the due-date code.

> **Not ready to run yet.** This kit was built from the lab's page with no API key, and no run is recorded yet, here or in Lab 24. Every task's replay step needs a recording that is not here, so the setup step cannot yet show 40 of 41. Three fixtures are scripted, written by hand from the response shapes the two AI vendors document, and each says so in its own file. Nothing else in the kit stands in for a run.

- `brightline-ap/` is the repository at the end of Lab 24, with no git history, plus Lab 25's starting files. The setup step starts its git history, with one first commit, "Start from the end of Chapter 24", and tags it `lab25-start`.
- `LAB.md` is a copy of the lab's steps.
- Each task's answer key is a separate download, linked from its task's "Check it now" in `LAB.md`, and is not in the zip. Open a key in a text editor only, never in the agent.

## What `brightline-ap/` adds for this lab

| Path | What |
| --- | --- |
| `data/invoices/new/` | INV-8340 from Midwest Packaging Co., in its new layout, and Ana's values for it. Owned files. You type them into the golden set in Task 3 |
| `src/extract/due-date.ts` and its Python twin | The due-date code, which your gates stand in front of. It raises on terms it does not know |
| `tests/fixtures/extract/` | This morning's answer for INV-8340, and the extraction's answers on your next two prompt versions. **Not recorded yet** |
| `tests/fixtures/revisions/broad-rewrite/` | Task 2's larger rewrite of the prompt, with its run. **Not recorded yet** |
| `tests/fixtures/output/` | Task 4's three fixtures. `refusal.json` is **scripted**. `max-tokens.json` and `wrong-total.json` are **not recorded yet**, and hold no response |
| `tests/fixtures/openai/extract/` | Task 5's fixtures. `refusal.json` and `incomplete.json` are **scripted**. The 16 answers are **not recorded yet** |
| `ports/ch25.md` | Your record: one line a task |
| `docs/chapter-25/` | The chapter's overview and concepts 25.1 to 25.11, as text for your coding agents |

From Lab 24 it keeps the golden set (41 cases: 26 AP questions and 15 invoice extractions), the threshold in `data/golden/threshold.yaml` (40 of 41, naming the one red case), and the extraction prompt, `prompts/extract-invoice.v1.md`. You add `extract-invoice.v2.md` in Task 1 and `extract-invoice.v3.md` in Task 3.

## Install, and the offline tests

You need Node 22.22.0 or later, Python 3.12 or later with uv, git, the GitHub CLI, and the Claude Code, Codex and OpenCode apps, signed in. In `brightline-ap/`:

```text
npm ci
cd py && uv sync --locked
```

Then run the offline tests `brightline-ap/README.md` lists under "Prompts and structured output (Chapter 25)". None needs a key or a network: the type checks, `npm run test:eval` (60), `npm run test:hosted` (32), `npm run test:portal` (54), `npm run test:auth` (30), `npm run test:loop` and `npm run test:sdk` (32 and 15), `npm test` (4), `npm run test:promptfoo` (3), and in Python `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py` and `npm run test:sdk:py` (12, 7, 22 and 13).

The tests you write in Tasks 1, 3 and 4 run with `npm run test:output`, and in Python with `npm run test:output:py`. At the start `npm run test:output` finds no test and ends cleanly.

## Replay, and live steps

Every task is written to replay recorded answers, with no key. Until the recordings are in, `npm run eval` stops and says that nothing is recorded. A step that calls a model says how many requests it sends, and you can skip it and read the task with the chapter.

Today in the lab is Monday, April 19, 2027. The people and companies are invented. Your keys are made by you, in each platform's own console, and go only into `.secrets/`, which git ignores. The agent never reads them.

**Old numbers.** This lab's files use the book's own chapter number: `docs/chapter-25/` and `ports/ch25.md`. Labs 21 to 23 keep their earlier numbers, so Chapter 23's text is in `docs/chapter-22/`, and there is no `docs/chapter-23/`.
