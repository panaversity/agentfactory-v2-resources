# Task 3. Build it again on the OpenAI Agents SDK

Reference: `solution/src/sdk-worker.ts` and `solution/tests/sdk.test.ts`.

Results: (b) and (c) pass. (a) fails, as expected (`it.fails`).

**Why, in one sentence.** The SDK saves the run state when it pauses for approval, so a restart while waiting loses nothing; but after the approval nothing saves the state, nothing wakes the object after the crash, and the key is new on every run, so the run never finishes and a retry would pay again.
