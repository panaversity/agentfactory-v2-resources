# Task 1. Write the spec

A spec that works names the source (the month's usage rows and their six kinds), the lines, and the four failure tests from 37.8. Three details make the difference:

1. **What "once" means.** Two rows are the same call when they share a `callId`. Without this, failure test 1 has nothing to test.
2. **What decides "learning".** Not only the kind: a row from the `dreaming` or `evaluate` Workflow, or a `reflect` call, is learning even if its kind says `model`. Without this rule, failure test 2 passes on the test row and misses the misfiled run in the real month.
3. **Exact money.** Integer nano-dollars, read from the decimal string. Micro-dollars are not enough: $0.0000005 is half a micro-dollar.

**Would each failure test fail on a wrong report?** Check by breaking the code once for each: count by row ID instead of call ID (test 1 fails), file by kind only (test 2 fails), add floats (test 3 fails), drop the bill comparison (test 4 fails).

The reference is `solution/spec-report.example.md`.
