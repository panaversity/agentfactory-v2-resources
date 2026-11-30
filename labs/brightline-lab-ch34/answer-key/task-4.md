# Task 4. The review and the coordinator

Tests 3, 4 and 6 pass, and the concurrency tests in `solution/tests/coordinator.test.ts`.

The line of the 34.8 checklist that takes longest is usually "every model call reserves". It is easy to add the reservation to the conversation and forget the Workflow's model step. In the reference, `suggestMatches` reserves and settles for each unclear invoice.

Things that are easy to get wrong:
- An `await` between reading the budget and saving the reservation. With it, twenty reservations against room for fifteen all succeed. The 34.7 test catches it.
- A lock with no expiry. A conversation that crashes holding it blocks that supplier forever.
- A lock holder that is new on every run. Use the conversation and the post's saved key, so a replay can take its own lock back.
- The revoke check only at the start of the Workflow. It must also run in `check the review` and again inside `publish report`.
