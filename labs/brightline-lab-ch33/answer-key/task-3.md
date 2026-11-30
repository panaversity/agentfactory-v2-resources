# Task 3. Build the approval

Tests 2, 3, 4 and 5 pass.

The order of checks in `approve` is the point of the task:
1. The signature and the expiry (`verifyToken`, with the test clock's time).
2. The conversation in the token is this object.
3. The reviewer in the token is the spec's reviewer.
4. The link is unused (`claim` the token ID; a second claim fails).
5. Only then `harness.signal(...)`.

The reviewer's name comes from the signed token. If the endpoint reads a `by` field from the request body, anyone with the URL can approve as anyone.

The search for `setTimeout`, `setInterval` and `while (` should find nothing in the wait. The wait is `return { kind: "sleep", signals: [Approval.key("answer")], until }`, and Pi wakes the tool when the signal arrives or the deadline passes.

The token ID is saved with `api.memo`, so if the object restarts while the tool runs, the replay records the same link, not a second one.

Reference: `solution/src/approvals.ts` and `request_approval` in `solution/src/tools/index.ts`.
