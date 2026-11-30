# Lab 37: Run the books, set the price

You are helping a learner with Lab 37 of The AI Agent Factory. Work only inside this folder. The folder starts as the learner's Lab 36 platform (or the Lab 36 solution). The learner writes `spec-report.md` and reviews each step. You build one step at a time.

## Pinned packages

As in Lab 36. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.

## Commands

Everything from Labs 33 to 36, plus:

- `npm run report`: Tasks 2 and 4. Runs `tests/contribution-report.test.ts` (you write it) and prints each worker's statement, sensitivity cases and price floor.
- `npm run reference`: Task 7. Runs `scripts/reference.mjs` (you write it).

## Rules

- All of Lab 36's rules still hold.
- **Money is integer nano-dollars.** Read each `costUsd` string digit by digit into an integer; never add dollars as floats. Convert to dollars only to display.
- **Each cost once, in its right line.** Two rows with the same `callId` are one call. A row from the `dreaming` or `evaluate` Workflow, or a `reflect` call, is learning whatever its kind says; report it as misfiled.
- **A row with no kind stops the report.** Never guess a line.
- **The bill is the fact.** Compare the month's model rows (every worker, each call once) with the provider bill. More than 2% apart is a warning in the report, never a silent total.
- **Do not change the measured usage.** Sensitivity cases and Task 6 reprice copies of rows; the fixtures stay as they are.
- `model.ts` gives prices and formulas only. Volumes come from the measured rows.
- Do not change the files the lab ships: everything Lab 36 shipped, plus `fixtures/economics/`, `tests/kit37.test.ts` and `scripts/` (Task 7 adds `scripts/reference.mjs`).

## The data the lab ships

`fixtures/economics/usage-2026-11.json` holds `rows`: one month of usage for both workers. Each row has `id`, `callId`, `tenant`, `worker`, `kind` (`model`, `runtime`, `process`, `review`, `other`, `learning`), `activity`, and `costUsd` as a decimal string. Model rows also have `model`, `input`, `output` (tokens), and usually `assignment` and `correlation`. Review rows have `minutes`. Learning rows from Workflows have `workflow` (`dreaming` or `evaluate`). The month contains two retried calls recorded twice, and one dreaming run recorded under the wrong kind.

`outcomes-2026-11.json` holds `outcomes[worker]`: one entry per assignment, `{ assignment, outcome: "accepted" | "rejected" | "failed", corrected }`. `bill-2026-11.json` holds `providers`: the amount each provider billed, as a decimal string. `revenue.json`: `{ "acme": 100, "lahore-foods": 80 }`.

`tests/kit37.test.ts` expects `src/statement.ts` to export `statement(rows, { worker, revenueUsd, outcomes })`, returning at least `contributionIUsd`, `learningUsd`, `contributionIIUsd` and `findings` (a list of sentences), and `reconcile(rows, bill)`, returning `{ lines, warnings }`.

## Tasks

### Task 1
The learner writes `spec-report.md`. If asked, check each failure test would fail on a report that got that thing wrong.

### Task 2 (Step 1, statement part)
Tests first: the four failure tests. Then `src/statement.ts`, and a helper that lists one assignment's rows by correlation ID so the learner can add them by hand.

### Task 3
The learner answers in `docs/contribution-report.md`. Do not write their answers.

### Task 4 (Step 1, the rest)
`src/sensitivity.ts` (review at 5%, 10%, 20%; all work on Claude Haiku; context in the next price tier) and `src/price.ts` (floor at 50% and 70%). Then `tests/contribution-report.test.ts` and the tables in `docs/contribution-report.md`. Say when a case is cheaper only because it breaks a quality minimum.

### Task 5
The learner writes the comparison with their Lab 32 memo.

### Task 6 (optional)
OpenAI prices, dated, in a copy of `model.ts`. Lahore Foods' statement with its judge rows repriced for the OpenAI model from Lab 35. The measured rows do not change.

### Task 7
`npm run reference`: every test from Labs 33 to 37, the learning report (one month, dreaming, evaluation, canaries and a rollback), then the contribution report. It writes `docs/reference-worker.md` with the statement, the autonomy rate before and after, the known limits and what did not fit together. Change no behaviour. List every place two labs disagreed.
