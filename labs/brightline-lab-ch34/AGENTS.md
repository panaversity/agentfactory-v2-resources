# Lab 34: Workers delegate, Workflows execute

You are helping a learner with Lab 34 of The AI Agent Factory. Work only inside this folder. The folder starts as the learner's Lab 33 worker (or the Lab 33 solution). The learner writes `spec-reconcile.md` and reviews each step. You build one step at a time.

## Pinned packages

As in Lab 33: `agents` 0.35.x, `@earendil-works/pi-durable` 1.8.x, `@cloudflare/vitest-plugin` 1.10.x, `vitest` 4.1.x. Read `node_modules/agents/docs/harnesses/pi.md` and `docs/lifecycle.md` before you write Pi or Lifecycle code. Read the installed Workflows types (`@cloudflare/workers-types`, `WorkflowEntrypoint`) before Step 2. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.

## Commands

Everything from Lab 33 (`npm test`, `golden`, `batch`, `dev`, `send`, `crash`, `ledger`, `advance`), plus, with `npm run dev` running:

- `npm run event -- INV-2104 [eventId] [--bad]`: the fake accounting system sends a signed `invoice.created` web event (`--bad` signs it wrongly).
- `npm run crash -- after-create`: the next `start_reconciliation` crashes its object right after it creates the Workflow.
- `npm run process -- recon-acme-2026-11`: the process record, the Workflow's status, the review link and any publication.
- `npm run review -- recon-acme-2026-11 yes` (or `no "reason"`): answer the review, standing in for Ana Morales.
- `npm run revoke -- "reason"`, and `npm run revoke -- --undo`.

## Rules

- All of Lab 33's rules still hold: no API key, no secret in a file, ask the ledger, nothing at module scope, nothing waits by looping.
- A Workflow instance ID uses only letters, digits, `-` and `_`. Never `:`. `startOnce` re-throws any error that is not "already exists".
- Two `create` calls with one ID, at the same moment, can both return without an error. One Workflow runs, but `create` alone does not say who started it. So before a caller says "started", it claims the start in Postgres: one insert into `process_events` with the event ID `<processId>:claimed`, `on conflict do nothing returning`. Only the caller that gets a row back says "started".
- A test that starts a Workflow waits for it before the test ends, for example with `reviewLink(processId)` from `tests/recon-helpers.ts`. A Workflow still working when the test file ends can fail the run, even when every test passed.
- Every `step.do` returns plain, small data: IDs and totals, never whole records or class instances.
- A conversation's own timers go through Lifecycle's jobs (`this.lifecycle.jobs.push` and `onJob`), never `ctx.storage.setAlarm`.
- Every model call reserves from the coordinator first, including the model step inside the Workflow. The coordinator reads and writes its SQLite with no `await` in between.
- Check the revoke flag at the step that acts (post, publish, start), not only at the start of a run.
- Do not change the files the lab ships: `src/ledger.ts`, `src/db.ts`, `src/recorded.ts`, `src/fixtures.ts`, `src/accounting.ts`, `src/test-clock.ts`, `src/model.ts`, `src/contract.ts`, `fixtures/`, `golden/`, `tests/helpers.ts`, `tests/recon-helpers.ts`, `tests/golden.test.ts`, `tests/batch.test.ts`, `tests/kit34.test.ts`, `scripts/`.

## The contract the shipped files expect

**Bindings** in `cloudflare.config.ts`: `RECONCILE` (Workflow `reconcile`, class `Reconcile`, also listed in `exports`), `INVOICES` (queue producer, and a queue trigger that consumes `brightline-invoices`), `COORDINATOR` (Durable Object class `Coordinator`, a new SQLite class in `exports`), and an hourly cron trigger `0 * * * *`. Secrets: `APPROVAL_SECRET`, `WEBHOOK_SECRET`.

**`src/contract.ts`** (shipped) holds the role contract's rules: report reviewers per client, the escalation person, the 7-day review wait, the $0.50 model budget per reconciliation, the worker's monthly model budget, the lock expiry, and the clients with their time zones.

**Postgres** (through `db(env)`; add `migrations/0003_processes.sql` and list it in `src/migrations.ts`). The test helpers read these tables:

| Table | Key | Used for |
| --- | --- | --- |
| `processes` | `process_id` | the record of each delegated process: `client`, `month`, `conversation`, `authorized_by`, `status` (`started`, `waiting_review`, `published`, `rejected`, `escalated`, `stopped`), `report_hash` |
| `process_events` | `event_id` | the consumer's unique events, such as `recon-acme-2026-11:started`, and the claim `recon-acme-2026-11:claimed`; the `review_requested` event's `body` holds the review `link` |
| `web_events` | `event_id` | `status` (`seen`, `routed`, `held`) and `attempts` |
| `publications` | `key` | `recon-acme-2026-11:publish`, one row per published report |
| `used_review_tokens` | `token_id` | a review link used once |
| `step_runs` | `key` | `processId:step name` and `n`, how many times a step's code really ran |

**The Workflow.** `Reconcile` takes `{ client, month, processId, conversation?, budgetUsd?, faults? }`. `faults` is for tests only: `matchInterruptOnce` throws in step 4 on its first run; `publishFailAfterWrite: n` throws after the publication is written, n times. Name the steps exactly: `fetch invoices`, `fetch purchase orders`, `clean records`, `match by rule`, `model on unclear cases` (returns `{ suggested, needsPerson, costUsd }`; an invoice over the budget is `{ id, why: "model budget used up" }`), `write report`, `ask for review`, `wait for review` (event type `report-review`), `check the review`, `publish report`, `escalate`, `tell the worker`. The run's output is `{ status: "published" | "rejected" | "escalated" | "stopped", reason? }`; a rejection's reason is `rejected by <reviewer>: <reason>`. Step 10 sends `Reconciliation <processId>: <outcome>. <text>` to the conversation, with operation ID `<processId>:result`.

**The review link.** `<BASE_URL>/review?token=…`, a signed token naming the process, client, reviewer and report hash. `POST /review` checks the signature, claims the token once (a second click gives `{ error: "link already used" }`), then sends the event. The five checks run in the Workflow's `check the review` step.

**Web events.** `POST /events` with header `x-brightline-signature: sha256=<hex HMAC of the raw body>`. The body is `{ eventId, type: "invoice.created", client, invoice }`. A bad signature gives 401. The consumer (`queue` handler) routes to the conversation `<client>-<invoice>` with `Pay invoice <invoice>` and the event ID as the operation ID. While the worker is revoked, events are held; `POST /coordinator/unrevoke` routes them and returns `{ revoked: false, released: ["<eventId>: routed"] }`.

**The coordinator** is named `coordinator-brightline-ap`. Methods: `reserve(amountUsd, purpose)` → `{ ok, id? }`, `settle(id, actualUsd)`, `budget()` → `{ limitUsd, spentUsd }`, `setBudget(limitUsd, spentUsd?)`, `lock(resource, holder, ttlMs?)` → `{ ok }`, `unlock(resource, holder)`, `isRevoked()`, `revoke(reason, by)`, `unrevoke(by)`, `activeRelease()`, `activateRelease(newId, expectedCurrentId)` → `{ ok }`.

**The worker's new tools** and the results the recorded answers read:

| Tool | Arguments | Result |
| --- | --- | --- |
| `start_reconciliation` | `client`, `month` | `started recon-…` or `recon-… is already running; I did not start a second one` |
| `reconciliation_status` | `client`, `month` | `recon-acme-2026-11: waiting_review, report sha256:…` |
| `set_reminder` | `inDays`, `invoice` | `in 3 days, if INV-… is still not paid`; when due and still unpaid, the conversation gets `Reminder: INV-… is still not paid. Ana has not answered.` |

`post_invoice` refuses with `refused: the worker is revoked; nothing was posted`, and takes the lock `supplier:<name>` with a holder that is the same on a replay. When the lock is taken, it sleeps two seconds with Pi and tries again.

**New `ApWorker` methods and routes:** `outbox()` (`{ eventId, kind, sent }`), `reminders()` (`{ id, about, fired }`), `advance(ms)` also runs due reminders. Routes: `/process/:id`, `/review`, `/events`, `/web-events`, `/coordinator`, `/coordinator/revoke`, `/coordinator/unrevoke`, `/cron?at=<ISO time>`, `/check?months=2026-11`, `/c/:id/outbox`, `/c/:id/reminders`, and `/ledger/crash?at=after-create`.

## Tasks

### Task 0
Read this file, `README.md` and the Lab 33 code. Install, run `npm test`. The Lab 33 tests pass; `tests/kit34.test.ts` fails because the new bindings do not exist. Change nothing.

### Task 1
The learner writes `spec-reconcile.md`. If asked, check it: every step that changes something outside has a key, and every failure test can be checked from the tables above.

### Task 2 (Step 1 and the schedule)
Write the tests first: a bad signature is refused; the same event three times reaches the worker once; a crash in the consumer after recording the ID does not lose the invoice (`createMessageBatch` and `getQueueResult` from `cloudflare:test`). Then the endpoint (check, queue, reply) and the consumer. The schedule runs every hour and starts a reconciliation when it is 06:00 on the 1st in a client's time zone, for the month before; firing twice starts one.

### Task 3 (Steps 2, 3 and 4)
Tests 1, 2, 5 and 7 first, with `introspectWorkflowInstance` (`disableRetryDelays`, `mockStepError`, `waitForStepResult`). Then `src/reconcile.ts`, the two tools, `startOnce` and the claim, the outbox in the conversation object (one `transactionSync` with the assignment), the `process_events` consumer, and the hourly check, which reports and fixes nothing. A test that kills the object right after the Workflow is created must find one instance and a record that caught up.

### Task 4 (Steps 5 and 6)
Tests 3, 4 and 6 first (`forceEventTimeout` for test 4), then the review. Then the concurrency tests from 34.7, then `src/coordinator.ts`, the reservation before every model call (use the `before` hook of `recordedProvider`), the supplier lock in `post_invoice`, and the revoke checks.

### Tasks 5 to 7
The learner runs these with the scripts. Help them read the results. Do not answer reviews or approvals yourself.

### Task 8
`set_reminder` in a second conversation, through Lifecycle's jobs. Port (optional): write `docs/handoff-review.md` as the learner asks.
