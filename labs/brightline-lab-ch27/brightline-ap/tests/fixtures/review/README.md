# The review check's three fixtures

Each file is one run's events, in the shapes `src/hosted/check-triage.ts` reads. They were made by script
from the lab's data (`data-month-end/` and `docs/policies/`), as Task 1, step 4 asks: the tool results are
the practice connector's own answers, and the review is a stand-in written from the data. **None is a
recorded run, and no model wrote any part of one.** The decisions in them are not the worker's: the check
never reads whether a decision is right.

| File | The review in it | The check |
| --- | --- | --- |
| `passes.json` | 20 entries, and each of the 7 problems has a policy line that `search_policy` returned | passes |
| `problem-without-line.json` | The same, but INV-8342 is a problem with a reason and no line | fails, on INV-8342 |
| `line-not-returned.json` | The same, but INV-8340 cites `docs/policies/payments.md:2`, a file that does not exist | fails, on INV-8340 |
