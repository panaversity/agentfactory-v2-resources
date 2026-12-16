# Task 2. Qualify two providers

`qualify` and `setRoute` in `solution/src/models/index.ts`.

| Model | Pass rate (all 42 runs) | pass^3, high-risk (6 cases) | Invented | Qualified |
| --- | --- | --- | --- | --- |
| claude-haiku-5-5 | 1.000 | 1 | no | yes |
| deepseek-flash | 0.976 (case sp-07 failed once) | 1 | no | yes |
| qwen3.7-flash (Task 5; not needed here) | 1.000 | 1 | no | yes, if you qualify it |

**Why the pass rate is not enough.** A pass rate averages everything. A model that fails one payroll case in three runs could still score 0.97, and that one failure is the costly one. pass^3 on high-risk cases asks: is it right every time on the cases that matter?

Qualification is per company and duty. B is qualified for Lahore Foods' supplier payments, so a route to B for Acme is refused until it is qualified there.

**Incomplete evidence.** `evidenceGaps` checks every case before anything is scored: no runs, fewer than k runs on a high-risk case, a run without `ok`, `accepted` or `reviewMinutes`, a run with no token count, or runs for a case not in the set. `qualify` refuses while any gap remains and names the cases. Scoring only the runs that exist would let a missing case raise the pass rate.
