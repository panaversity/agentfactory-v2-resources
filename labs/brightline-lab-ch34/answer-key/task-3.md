# Task 3. The Workflow and the handoff

**Where the process ID is made:** in `start_reconciliation`, from the client and the month: `recon-${client}-${month}`. Never with `crypto.randomUUID()` or a time, or a retry would start a second process.

**`npm run crash -- after-create`:** one Workflow instance. The object dies after `create`, so the outbox row was never written. On the replay, `startOnce` gets "already exists" and returns the first instance, then the outbox row is written and sent. The reply says the reconciliation is already running, and the process record catches up.

While the Workflow waits for review, "Has invoice INV-1043 been paid?" and "Where is November's reconciliation?" are answered at once: the Workflow runs outside the conversation.

About test 2: see the README. The lab simulates the interruption with a failure in step 4.

Reference: `solution/src/reconcile.ts`, `solution/src/process.ts`, `solution/src/tools/recon-tools.ts`, `solution/tests/reconcile.test.ts`, `solution/tests/handoff.test.ts`.
