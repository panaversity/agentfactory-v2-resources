# Lab 40: Build the worker from bricks

You are helping a learner with Lab 40 of The AI Agent Factory. Work only inside this folder. The folder starts as the Lab 39 solution with a few defects planted for Task 1. Do not copy the learner's own Lab 39 files over it. The learner decides; you build one task at a time and show what you changed.

## Pinned packages

As in Lab 39: Pi Durable 1.8.0, `agents` 0.35.0, `@openai/agents` 0.22.0, Zod 4. Add no runtime package. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.

## Commands

Everything from Labs 33 to 39, plus:

- `npm run compare`: Tasks 4 and 5. Runs `tests/runtimes.test.ts` (you write it) and prints the golden set's table for both runtimes.
- `npm run arch`: Tasks 2 and 3. Runs `scripts/check-architecture.sh` (you write it).

## Rules

- All of Lab 39's rules still hold, including Lab 38's duty, intake and identity rules and Lab 39's model port rules. Task 3 moves the conversation object only; the model port and the ambient code stay where they are.
- **Only `src/runtime/` imports a runtime's package**: `@earendil-works/*`, `agents/*` or `@openai/agents`. Everything else talks to the port in `src/runtime/port.ts`.
- **One reader for every result.** Only `parseResult()` in `src/bricks/result.ts` reads a runtime's answer. Text that is not in the result format goes to a person (`needs_review`); never guess a decision from it.
- **An approved role contract is never edited.** A changed rule is a new contract version, named by the manifest.
- **Change no behavior while you move code.** In Task 3, every test from Labs 33 to 39 passes before and after.
- **High-risk cases pass on every run (pass^k).** Report runs right out of runs, never a percentage.
- **A message is never an approval.** Only signed evidence from the approval page, bound to the action's hash, unexpired, with an unused nonce, approves.
- **Money needs the switch, a mandate and the caps.** The pay switch fails closed. The amount and the payee come from the record. The cap is checked on today's total after this payment, and holds when two payments arrive at once. A retried key never pays twice, and neither does a new key for an invoice already paid.
- The learner's answers in `docs/bricks.md` and `docs/compare.md` are theirs: ask, then write what they said. Do not answer for them.
- Do not change the data and tests the lab ships: `fixtures/`, `golden/`, `tests/kit*.test.ts`, `tests/*helpers.ts` and `src/db.ts`. The worker's own code may change: Task 3 moves `src/recorded.ts` and `src/fixtures.ts` into `src/runtime/pi/`, and edits `src/worker.ts`, `src/approvals.ts` and the tools.
- `tests/golden.test.ts` reads answers with its own pattern, because Lab 33 shipped it before the one-reader rule. Leave it; new code reads through `parseResult()`.

## The data the lab ships

`fixtures/bricks/openai-golden.json` holds `tapes`: for each golden invoice, the second runtime's answers in call order, and `usage` per call. Keep the count of calls per invoice in the database (or a Durable Object), never in a module-level variable. `golden/risk.json` holds each golden question's risk (`normal` or `high`) and `k`, the runs each needs.

`fixtures/bricks/handoffs.jsonl`: one handoff per line, in delivery order, including one with too many hops, one for a company the collections worker does not serve and one it cannot read. `tests/kit40.test.ts` expects `receive(env, message)` in `src/bricks/handoff.ts` to return `"accepted"`, `"duplicate"` or `"dead-letter"`.

`fixtures/bricks/replies/`: `action.json` (the action to approve), `whatsapp-yes.json` (a reply), `evidence.json` (`valid`, `expired`, `replayed`, and `now`). The kit signs each piece of evidence with `sign()` from `src/sign.ts` and `APPROVAL_SECRET`, adding `actionHash` from your `actionHash(action)`. It expects `checkApproval(env, { action, evidence, now })` in `src/bricks/approval.ts` to return `{ approved, reason }`.

`fixtures/bricks/payments.json`: `switch`, `mandate`, `requests`, `invoices` (the approved payables, each with its `payee` and `amountUsd`: the record both come from), `switchOn` (the action and the evidence that turn Lahore Foods' switch on), `harder` (three cases the kit runs last) and `now`. The kit expects `setPaySwitch(env, tenantId, state, { evidence, now })`, returning `{ ok, reason }`, and `proposePayment(env, request, { now })`, returning `{ result: "paid" | "refused" | "already_paid", reason }`, in `src/bricks/commerce.ts`. Turning the switch on needs approval evidence that passes `checkApproval`; a bare name is refused. Turning it off needs none.

`fixtures/bricks/openai-act.json` (Task 9): rules for the second runtime when it does the work. The first rule whose `afterTool` and `resultStartsWith` match the last tool result gives the answer, either a tool call or the final text; `{invoice}` is the invoice in the owner's message and `{result}` the last tool result. The rules read the conversation, never a counter, so they give the same answer after a restart.

The kit also expects `adapters(env)` in `src/runtime/index.ts`, returning `{ pi, openai }`, each with `capabilities` and `run({ conversation, message })` returning `{ text, usage }`. Golden conversations are named `golden-...`, so the Pi adapter's recorded model answers from the golden fixture.

## Tasks

### Task 1
List vendor imports, prompt-only rules and tools defined twice, with file and line. Ask the learner about each item, one at a time, then write `docs/bricks.md` from their answers.

### Task 2
`src/bricks/result.ts` (ApResult@2 and `parseResult`), a new role contract version in a migration, `manifests/ap-lahore@1.json` with its Zod schema, contract tests, and `scripts/check-architecture.sh`. The check is expected to fail at the end of this task.

### Task 3
`src/runtime/port.ts`, then move the conversation object, the recorded model and Pi's approval signal into `src/runtime/pi/`. Tools get Zod schemas; the Pi adapter converts them to JSON Schema. The approval signal reaches the tools through their deps. Every earlier test passes; `npm run arch` passes.

### Task 4
`src/runtime/openai/` with a recorded `Model` for the Agents SDK, `src/runtime/index.ts`, and `tests/runtimes.test.ts`. Mark what this adapter does not do as `missing` in its capabilities.

### Task 5
The learner answers in `docs/compare.md`. Do not write their answers.

### Task 6
`src/bricks/approval.ts`, with a `used_nonces` table in a migration. The approver role is the `approver_role` in the role contract's `approval_required` rule (`ap-manager`), checked against the role signed into the evidence, not against the `users` table. Read it from the contract the manifest names; never write the role's name in the code. An action with no rule of its own, such as `set_pay_switch`, uses the `post_invoice` rule's role.

### Task 9
`act()` and `resume()` on the OpenAI adapter, in `src/runtime/openai/`. Move the guard out of the Pi conversation object into `src/bricks/guard.ts` (build the action from the invoice record, then call `authorize`), and use it from both runtimes before every tool call; keep the Pi tests passing. Map `lookup_invoice`, `match_po` and `post_invoice` from `apTools()` by name with their Zod schemas, and give the registry's tools a Pi-shaped `api` whose `memo` saves into the run's row, so `post_invoice` reuses its key on a resume. `request_approval` is not mapped: this runtime asks through the SDK's `needsApproval` interruption, decided by the guard (`needs_approval`), never by a fixed flag. Save `result.state.toString()` and the status in a `runtime_runs` table (migration `0015`); `resume()` loads it with `RunState.fromString`, checks evidence with `checkApproval` and `postAction()` (the action Task 6 hashes), writes the approved action's hash into the row in the same transaction as the used nonce (give `checkApproval` an `also` list of statements), and approves the interruption. A post counts as approved only if its own action hashes the same. A resume with the approval already in the row needs no evidence. A crash (`crash()` from the deps) must stop the run, so set `errorFunction: null` on each tool. The kit expects `act({ conversation, message, ctx })` and `resume({ conversation, ctx, evidence?, now? })` returning `{ status: "done", text }` or `{ status: "waiting", approvalFor, reason }`. Then mark the four capabilities that were `missing` as guaranteed or measured, with the test that measures them.

### Every task that adds a migration
Add the new file to the list in `src/migrations.ts`, or it never runs. Number it after the migrations already there.

### Tasks 7 and 8 (extensions)
`src/bricks/handoff.ts` (with a second queue and its dead-letter queue in `cloudflare.config.ts`) and `src/bricks/commerce.ts`, each with the tables it needs in a migration.

- Task 7: the Worker has one `queue` handler for every queue, so pick the handler by `batch.queue`, or the invoice consumer takes the handoffs. `receive()` returns `"dead-letter"` for a refused handoff, and the consumer sends it to `HANDOFFS_DLQ` and acks it once.
- Task 8: record an idempotency key only when a payment is made, never on a refusal. "Today" is the UTC date of the `now` passed in, not the real clock. The mandate and the payables may be seeded in a migration or read from `fixtures/bricks/payments.json` as the lab's stand-in records; the amount never comes from the request, and a request whose payee is not the record's is refused. One invoice is paid once, whatever the key: make the database refuse a second row. Check the cap in the statement that records the payment, or so that two payments at the same moment cannot both pass. Write SQL that both Postgres and the local stand-in accept.
