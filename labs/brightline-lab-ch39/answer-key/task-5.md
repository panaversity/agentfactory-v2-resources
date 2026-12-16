# Task 5. The model league

`solution/src/models/league.ts`.

| | claude-haiku-5-5 (A) | qwen3.7-flash (C) |
| --- | --- | --- |
| Cost per call | $0.000515 | $0.000152 |
| Pass rate | 1.000 | 1.000 |
| pass^3, high-risk | 1 | 1 |
| Runs accepted | 42 of 42 | 30 of 42 |
| Review minutes per run | 1.5 | 2.5 |
| Cost per accepted task | $0.301 | $0.700 |
| Held-out cases scored | 4 | 4 |

**Decision: keep A.** C meets every floor and passes as many cases as A, so quality does not decide. Cost per accepted task does: C costs more than twice as much, because review dominates the cost and reviewers rejected 12 of its runs. A price list shows the first line. The decision needs the last.

**The unseen check.** The four held-out cases in your folder are practice cases. Instructors keep four unseen ones, with every model's runs, and swap them in to check your league. The decision should still be keep A, with 4 held-out cases scored. Code that names `sp-h1` to `sp-h4`, or a threshold tuned to them, fails that check.

**One set of floors.** The league asks `floorReason()`, the same function `qualify()` uses. An earlier version checked only pass^k and invented values in the league, so a challenger with missing runs or a pass rate under 0.90 could be promoted on evidence that qualification refuses. Whatever decides a promotion must refuse at least everything qualification refuses.
