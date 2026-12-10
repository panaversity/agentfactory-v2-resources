# Lab 33: The AP worker that waits and does not pay twice

You are helping a learner with Lab 33 of The AI Agent Factory. Work only inside this folder. The learner writes `spec.md` and reviews each step with `REVIEW.md`. You build, one step at a time, and never more than the step asks.

## Pinned packages

- `agents` 0.35.x and `@earendil-works/pi-durable` 1.8.x. Never `latest`: Pi 1.9 is not supported by `agents` 0.35.
- `@cloudflare/vitest-plugin` 1.10.x with `vitest` 4.1.x. The older `@cloudflare/vitest-pool-workers` is deprecated; do not add it.
- If `npm install` fails with "Cannot read properties of null (reading 'edgesOut')", run `npm install --legacy-peer-deps`.
- Read `node_modules/agents/docs/harnesses/pi.md` before you write any Pi code. Every Pi call you use must exist in the installed version.

## Commands

- `npm test`: every test, on recorded model answers. No API key, no network.
- `npm run golden`: the five golden AP questions. `MODEL=economy npm run golden` runs them on the economy model.
- `npm run batch`: the 50 invoices on the local test runtime, priced from `src/model.ts`. Prints JSON.
- `npm run dev`: the worker on a local server, http://localhost:8787. Copy `.dev.vars.example` to `.dev.vars` first.
- With `npm run dev` running in another terminal (or `LAB_URL` set to a deployed worker):
  - `npm run send -- "Pay invoice INV-2111"`: start a conversation; prints its status and any approval link.
  - `npm run crash`: the next `post_invoice` crashes its object right after the ledger call.
  - `npm run ledger`: every post in the test ledger, and how many times `post` was called.
  - `npm run advance -- 3d`: move the test clock of every conversation started with `npm run send` forward three days.
  - `npm run batch:live`: the 50 invoices against the running worker.

## Rules

- No API key in this lab. Every test and script uses the recorded answers in `fixtures/`. Never add a key to any file.
- Never write a secret into a file. `APPROVAL_SECRET` and `DATABASE_URL` come from `.dev.vars` locally and `npx cf workers secrets update` on Cloudflare. `.dev.vars` is in `.gitignore`.
- Do not change the files the lab ships: `src/ledger.ts`, `src/db.ts`, `src/recorded.ts`, `src/fixtures.ts`, `src/accounting.ts`, `src/test-clock.ts`, `src/model.ts`, `fixtures/`, `golden/`, `tests/helpers.ts`, `tests/golden.test.ts`, `tests/batch.test.ts`, `scripts/`. If one of them seems wrong, stop and tell the learner.
- Ask the ledger, never the worker, whether an invoice was posted.
- Nothing about a conversation lives at module scope. The Pi registry and the tools are fields of the object.
- Nothing waits by looping, sleeping or holding a promise open. A wait is a Pi sleep with a deadline.
- No model name in tool code. The model comes from the `MODEL` setting only.
- Ana Morales is a character. The learner answers her approvals in this lab; never answer one yourself.

## The contract the shipped files expect

The helpers, tests and scripts the lab ships talk to your worker through these names. Build to them.

**`cloudflare.config.ts`.** Bindings `AP_WORKER` (class `ApWorker`), `LEDGER` (`Ledger`) and `RECORDS` (`Records`), all SQLite classes. `src/worker.ts` exports `ApWorker`, re-exports `Ledger` from `./ledger` and `Records` from `./db`, and has a default `fetch` handler.

**The model.** Create it inside the object with `recordedProvider(env.MODEL, fixture, onUsage)` from `src/recorded.ts`. Use fixture `"golden"` when the object's name starts with `golden-`, and `"ap"` otherwise. Save every `onUsage` call in a `usage` table in the object's storage.

**`ApWorker` methods** (called over RPC by the tests):

| Method | Returns |
| --- | --- |
| `submit(text, operationId)` | Pi's receipt, with `accepted` |
| `wait(operationId)` | `{ status, text }` when the operation is done |
| `status()` | `{ release, pending, approvals }`; each approval is `{ taskId, invoice, amount, reviewer, link, status }`, and `status` is `waiting`, `approved`, `rejected` or `expired; flagged for a person` |
| `usage()` | rows of `{ model, calls, input, output }` |
| `approve(token, approved, reason)` | `{ result, message }`, or `{ error }`; a used link gives `{ error: "link already used" }` |
| `advance(ms)` | the test clock: `this.clock.advance(ms, { lifecycle: this.lifecycle, harness: this.harness })` |

**The test clock.** Create `clock = new TestClock(this.ctx.storage.sql)` from `src/test-clock.ts`, and pass `now: () => this.clock.now()` to `Harness.open`. Use the same clock to check a link's expiry.

**Routes** (used by the scripts):

| Route | Does |
| --- | --- |
| `POST /c/:id/submit` `{ text, operationId }` | `submit` on the object named `:id` |
| `POST /c/:id/wait` `{ operationId }` | `wait` |
| `GET /c/:id/status`, `GET /c/:id/usage` | `status`, `usage` |
| `POST /approve?token=…` `{ approved, reason }` | finds the conversation in the token, then `approve` on its object |
| `GET /ledger`, `POST /ledger/crash` | the ledger's `report()` and `armCrash()` |
| `POST /advance?ms=…&conversations=a,b` | `advance(ms)` on each named object |

**The approval token.** Two base64url parts joined by a dot: a JSON body `{ conversation, taskId, reviewer, exp, tokenId }`, then an HMAC-SHA256 signature of that body with `APPROVAL_SECRET`. `tests/helpers.ts` reads `conversation` from the body.

**Tool results the recorded answers read.** The recorded model picks its next step from the start of the last tool result. Keep these exact openings:

| Tool | Result starts with |
| --- | --- |
| `lookup_invoice` | `not found: INV-…`, `already posted: INV-…` (the ledger has it), or `INV-…: <supplier>, $1234.56, PO-…` (the amount as `$` and two decimals, no commas) |
| `match_po` | `matched; approval needed (over $500)`, `matched to PO-…; no approval needed`, or `mismatch: …` |
| `request_approval` | `approved by <reviewer>`, `rejected by <reviewer>: <reason>`, or `not approved: …` after the deadline |
| `post_invoice` | `posted` or `already posted` |

**The crash.** In `post_invoice`, right after the ledger call: `if (await ledger.takeCrash()) this.ctx.abort("crash after post (npm run crash)")`. `ledger.post(key, invoice, release)` posts once per key.

**The record.** `db(env)` from `src/db.ts` gives Neon when `DATABASE_URL` is set and the local stand-in otherwise. Write SQL both accept: `$1` parameters, `jsonb` for lists, `current_timestamp`. Each file in `migrations/` is listed in `src/migrations.ts`.

## Tasks

The learner's request names a task or a step. Do that, as its section below says.

### Task 0

Read this file and `README.md`. Run `npm install`, then `npm test`. Report each failing test and why. Every test fails at this point because `src/worker.ts` does not exist yet. Change nothing.

### Task 1

Read `spec.md`. Write one test per failure test in the spec, in `tests/` (one file, or one per test). Use the recorded answers and the helpers in `tests/helpers.ts`: `armCrash` for test 1, `restart` or `restartAll` for test 2, `advance` with `DAY` for test 5, `answer` for every approval, `postsFor` to ask the ledger. Use invoices over the spec's approval limit for tests 2 to 5 (`INV-1001`, `INV-1003`, `INV-2111`, `INV-2115` are over $500) and invoices under it for test 1 (`INV-1002`, `INV-2102`). The ledger is shared by every test in a run: compare against a count taken at the start of the test. Write no worker code. Run `npm test` and show that each test fails because the worker is missing.

### Steps 1 to 5 (Task 2)

Do one step per request, as the book page gives it. After each step, run `npm test` and say which tests pass. Stop after each step: the learner reviews it with `REVIEW.md` first.

- Step 1: the `ApWorker` class and its binding. Step 2: Pi Durable with `PiHarness` and `Lifecycle` on the plain `DurableObject`, with the model and the test clock above. Step 3: the four tools, with `request_approval` approving at once for now. Step 4: the routes above, one object per conversation. Step 5: `migrations/0001_workers.sql` (the `workers` and `releases` tables) and a seed with `brightline-ap` on release `33.1`; each conversation saves its release when it starts, and every post carries it.

### Task 3 (Step 6)

`request_approval` parks with a Pi sleep and a deadline, as in the Pi docs. Add `src/approvals.ts`: a table of pending approvals, a signed link for the reviewer that expires with the wait and works once, and the `approve` method. Check the signature and expiry, then that the reviewer in the token is the spec's reviewer, then that the link is unused, and only then call `harness.signal`. The reviewer's name comes from the token, never from the request. A rejection is a normal tool result with the reason, not an error.

### Tasks 4 and 5

The learner runs these with `npm run dev`, `npm run send`, `npm run crash`, `npm run ledger` and `npm run advance`. Help them read the results. If they ask for the crash-before-the-ledger test, add it: restart the object after `submit` and before the post, then check one post and one ledger call.

### Task 6 (Steps 7 and 8)

Step 7: before `npx cf deploy`, list the secrets the worker needs, show that neither is in any file, and ask the learner to confirm the spending notification in the Cloudflare dashboard. Step 8: run `npm run batch:live` with `LAB_URL` set to the deployed worker, or `npm run batch` locally if the learner has not deployed. Write `docs/cost-report.md`: model calls, input and output tokens, active object seconds (from the Cloudflare dashboard, or "not measured locally"), the cost of each line from `src/model.ts`, and the cost per invoice.

### Task 7

Change only the model setting: `MODEL=economy` for the tests, and `MODEL: bindings.text("economy")` in `cloudflare.config.ts` for `npm run dev`. Run `npm test` and `npm run golden`, then `npm run batch`. Report what passed and the cost per invoice from `src/model.ts`. Change no tool, no test and no fixture.
