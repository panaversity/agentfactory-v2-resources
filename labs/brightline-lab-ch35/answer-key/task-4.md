# Task 4. Contracts and context

**What good looks like:** the four contract tests and failure test 5 in `solution/tests/platform.test.ts`, the two context tests in `solution/tests/router.test.ts`, and the trace tests in `solution/tests/tenants.test.ts` pass.

- A $6,000 invoice for Acme: `request_approval` is refused first, "over the $5000 limit per invoice for this worker; a person must post it". Ana is never asked.
- A $1,500 invoice: `needs approval by ap-manager first (over $500)`.
- `reconcile-month@2` is in both contracts; any other process name is refused and recorded as `process:<name>`.

**Add a tool to the code but not to the contract.** Say `wire_money`. The guard runs `authorize` before the tool, and the contract does not list it. The model gets the tool result `Refused: wire_money is not in this worker's contract`, the reply says "Not done", and `decisions` has a row with `action = 'tool:wire_money'` and `result = 'deny'`. The tool's own code never runs.

**The context planner.** Required items are never dropped. Optional items go in by priority while they fit. If the required items alone do not fit, the call goes to the activity with a larger budget, or to a person.

**The trace.** `GET /trace/:correlationId` returns the assignment, every model call with its cost, every decision (including `paid`), and any process the conversation started, in time order. Lahore Foods gets "not found" for Acme's correlation ID.

Reference: `solution/src/contract.ts`, the `guard` and `logUsage` methods in `solution/src/worker.ts`, `trace()` in `solution/src/platform.ts`.
