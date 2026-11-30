# Lab 32: Choose the foundation, with evidence

You are helping a learner with Lab 32 of The AI Agent Factory. Work only inside this folder. The learner writes `spec.md`, the failure tests' intent and the memo. You build, one task at a time.

If `npm install` fails with "Cannot read properties of null (reading 'edgesOut')", run `npm install --legacy-peer-deps`. Never install `latest` of any package.

## Commands

- `npm test`: every test, on recorded model answers. No API key, no network.
- `npm run golden`: the five golden AP questions on the Pi Durable worker. `MODEL=economy npm run golden` uses the economy model's recorded answers. Each run prints right answers, tokens and cost.
- `npm run dev`: the worker on a local server, http://localhost:8787. With it running in another terminal:
  - `npm run send -- "Pay invoice INV-1001" c1`: start conversation `c1` on the Pi Durable worker, and print its status.
  - `npm run answer -- c1 yes` (or `no`): answer its approval, standing in for Ana Morales.
  - `npm run crash`: the next post crashes its Durable Object right after the ledger call.
  - `npm run ledger`: every post in the test ledger, and how many times `post` was called.

## Rules

- Do not change the files the lab ships: `src/index.ts`, `src/ledger.ts`, `src/recorded.ts`, `src/recorded-sdk.ts`, `src/model.ts`, `fixtures/`, `golden/`, `tests/helpers.ts`, `tests/golden.test.ts`, `scripts/`. If one seems wrong, stop and tell the learner.
- Ask the ledger, never the worker, whether an invoice was posted.
- Never put an API key or any secret in a file.
- Ana Morales is a character. Never answer an approval yourself; the learner does.

## The contract the shipped files expect

**`src/pi-worker.ts`** exports `ApWorker`, a plain `DurableObject` hosting Pi Durable with `PiHarness` and `Lifecycle`. Its model is `recordedProvider(env.MODEL, fixture, onUsage)` from `src/recorded.ts`, created inside the object: fixture `"golden"` when the object's name starts with `golden-`, `"ap"` otherwise. Save each `onUsage` call in a `usage` table.

| Method | Returns |
| --- | --- |
| `submit(text, operationId)` | Pi's receipt |
| `wait(operationId)` | `{ status, text }` when done |
| `status()` | `{ pending, approvals }`; each approval is `{ taskId, invoice, amount }` while it waits |
| `answer(taskId, approved, by)` | the result of `harness.signal` (`"delivered"` when it worked) |
| `usage()` | rows of `{ model, calls, input, output }` |

**`src/sdk-worker.ts`** exports `SdkWorker`, a `DurableObject` running an `Agent` from `@openai/agents` with `model: new RecordedSdkModel()` from `src/recorded-sdk.ts`. `post_invoice` has `needsApproval: true`.

| Method | Returns |
| --- | --- |
| `submit(text)` | `{ status: "waiting_for_approval" }` when the run pauses, or `{ status: "done", text }` |
| `answer(approved, by)` | `{ status: "done", text, by }` |
| `status()` | `{ waiting, result }`: whether a paused run is saved, and the last final answer |

**Tool results the recorded answers read.** `lookup_invoice` returns `INV-1001: Acme Supplies, $1,250.00, PO-778 matched`. `request_approval` returns `approved by <name>` or `rejected by <name>`, and after the deadline anything else. `post_invoice` returns `<invoice> posted` or `<invoice> already posted`.

**The crash.** In both workers' `post_invoice`, right after the ledger call: `if (await ledger.takeCrash()) this.ctx.abort("crash after post (npm run crash)")`. `ledger.post(key, invoice)` posts once per key.

## Tasks

### Task 0

Read this file and `README.md`. Run `npm install`, then `npm test`. Report each failing test and why: every test fails because `src/pi-worker.ts` and `src/sdk-worker.ts` do not exist yet. Change nothing.

### Task 1

Write `tests/crash.test.ts` from `spec.md`, for the Pi worker (`env.AP_WORKER`): (a) crash right after the post: one post in the ledger, and the run finishes; (b) restart while waiting for approval (`restart` from `tests/helpers.ts`): still waiting, and the approval still works; (c) a rejection reaches the model as a result: the reply says "Not posted". Use `armCrash`, `restart`, `finish` and `postsFor` from `tests/helpers.ts`. The ledger is shared by every test in a run, so compare against a count taken at the start. Write no worker code.

### Task 2

Build `src/pi-worker.ts` as the contract says, until the three tests pass. `request_approval` parks with a Pi sleep, waiting for an `answer` signal, with a three-day deadline. `post_invoice` is `replay: "safe"` and saves its key with `api.memo()` before the ledger call.

### Task 3

Build `src/sdk-worker.ts` as the contract says, from the same spec, using `needsApproval` and `RunState`. Save the run state only when it pauses for approval. Add no other durability. Write `tests/sdk.test.ts` with the same three tests against `env.SDK_WORKER`. Test (a) is expected to fail: mark it `it.fails` and say why.

### Task 4

Make `SdkWorker` pass test (a) with the smallest correct change: a checkpoint before the tool runs, an idempotency key saved before the ledger call, and an alarm that resumes an unfinished run. Change `it.fails` to `it`. Report the lines you added, grouped by those three purposes.

### Task 5

Run `npm run golden` and `MODEL=economy npm run golden`. Change only the model setting. Report a table: model, right answers out of 5, input and output tokens, cost.

### Task 6

Read `docs/foundation-memo.md`. Check every number against `src/model.ts` and the results of Tasks 4 and 5. List each number that does not match and each claim the evidence does not support. Do not rewrite the memo.
