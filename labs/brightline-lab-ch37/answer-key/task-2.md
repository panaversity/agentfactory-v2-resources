# Task 2. Build the statement

`solution/src/statement.ts` and `solution/tests/statement.test.ts`. All four failure tests pass, and on the recorded month the report says:

- `duplicate: u03867 repeats call c00011 (u00011); counted once`
- `duplicate: u03868 repeats call c00501 (u00501); counted once`
- `misfiled: a dreaming recorded as "model"; counted under learning` (Lahore Foods)

**One assignment by hand.** `corr-ac002` is an unclear invoice: four conversation calls ($0.00488), one extract call ($0.0004), one judge call ($0.0017) and one runtime row ($0.001152). Total $0.008132. The helper `forCorrelation(rows, "corr-ac002")` lists the rows.

**The bill.** Anthropic billed $4.60 against $4.67 at list prices (−1.54%). Alibaba Cloud billed $0.47 against $0.4722 (−0.47%). Both within 2%: no warning. Change the Anthropic bill to $3.40 and the warning appears.

**A trap to watch for.** Claude Code often compares *one worker's* model rows with the *whole* provider bill. That gives a large false warning, because the bill covers every worker. Reconciliation is month-level, across workers; the reference does it in `reconcile()`, separate from `statement()`.
