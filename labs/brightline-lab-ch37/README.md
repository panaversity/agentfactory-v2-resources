# Lab 37: Run the books, set the price

The lab for Chapter 37 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 36 solution. If you finished Lab 36, copy your own `src/`, `tests/`, `migrations/`, `docs/` and specs over it first. Either way, run `npm install`, then `npm test`: the earlier tests pass, and `tests/kit37.test.ts` fails until you build the statement in Task 2.

You do not need an API key, and nothing in this lab needs `npm run dev`.

| New in this lab | What is in it |
| --- | --- |
| `spec-report.md` | Empty. You write it in Task 1 |
| `fixtures/economics/usage-2026-11.json` | One month of usage rows for both workers: 3,868 rows of six kinds. Two retried calls are recorded twice, and one dreaming run is recorded under the wrong kind |
| `fixtures/economics/outcomes-2026-11.json` | Each assignment's outcome: accepted, rejected or failed, and whether it was corrected |
| `fixtures/economics/bill-2026-11.json` | A sample provider bill. Anthropic applied caching discounts; Alibaba Cloud rounds to the cent |
| `fixtures/economics/revenue.json` | $100 a month for Acme's worker, $80 for Lahore Foods' |
| `src/model.ts` | The paper's cost model, from Lab 32: prices and formulas |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch37-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**What the month is.** The rows are recorded, not measured on your own worker: Lab 36's usage table records only `work` and `learning`, with no runtime, review or other rows. One review policy is used: 10% of Acme's work and 8% of Lahore Foods' is checked, for 3 minutes each, at $12 an hour. That is one of the things Task 7 will tell you did not fit together.

**The numbers are yours to check.** Before you approve any total, add up one assignment's rows by hand.
