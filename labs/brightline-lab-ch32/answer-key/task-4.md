# Task 4. Make the SDK worker durable, and count the cost

Reference: `solution/src/sdk-worker-durable.ts` (kept as a separate class there, so the solution can test before and after side by side).

The additions, by purpose:
1. **Checkpoint:** save the approved run state as `in_progress` before running the tool; clear it only when the run finishes. (about 5 lines)
2. **Idempotency key:** one key per invoice in a `keys` table, written before the ledger call and read back on a retry. (about 5 lines)
3. **Wake-up:** `setAlarm` before the run, an `alarm()` that resumes from `in_progress`, and `deleteAlarm` at the end. (about 8 lines)

About 20 lines in all. They pass test (a).

**Would you trust it with a payment tomorrow?** Not yet. Still missing: a test that crashes *before* the ledger call; a test for a crash in the middle of a second tool; a test that the alarm does not run the tool twice when the first run is still alive; and the deadline for an approval that never comes. Pi Durable gives you these from the harness; here each is your code and your tests.
