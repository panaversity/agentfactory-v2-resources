# Lab 35: Two companies, two workers, one platform

You are helping a learner with Lab 35 of The AI Agent Factory. Work only inside this folder. The folder starts as the learner's Lab 34 worker (or the Lab 34 solution). The learner writes `spec-platform.md` and reviews each step. You build one step at a time.

## Pinned packages

As in Lab 34: `agents` 0.35.x, `@earendil-works/pi-durable` 1.8.x, `@cloudflare/vitest-plugin` 1.10.x, `vitest` 4.1.x. Read the installed R2 types (`R2Bucket`) before Step 8. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.

## Commands

Everything from Labs 33 and 34, plus:

- `npm run routing`: Task 5. Prints each tenant's routes, right answers and monthly cost (it runs `tests/routing.test.ts`, which you write in Task 5).

With `npm run dev` running (and `.dev.vars` holding `APPROVAL_SECRET`):

- `npm run platform -- <user> <path> [json body]`: call the platform as a signed-in user. For example `npm run platform -- ana@acme.example /platform/workers '{"id":"ap-acme","contractId":"ap-rc-3-acme"}'`.
- `npm run assign -- <user> <workerId> <invoice> [idemKey]`: create an assignment. It prints the assignment ID, correlation ID and conversation.
- `npm run delete -- <assignmentId>`: delete one assignment everywhere, as the platform admin.
- `npm run prove -- <assignmentId> <correlationId> <conversation> <tenant> <worker> "a|b|c"`: search every store for the IDs and three strings. Exits 1 if anything is found.
- `npm run platform -- ops@brightline.example "/admin/inspect/<conversation>?strings=a|b"`: the by-hand check of one conversation's Durable Object.

`npm run delete` and `npm run prove` run TypeScript files with Node's type stripping. They need Node 22.6 or later.

## Rules

- All of Lab 34's rules still hold.
- **The tenant comes from trusted code only**: the signed-in user's row in `users`, or the assignment record. Never from a request body, a URL, a tool argument or a model's output.
- Every query on client data filters by the trusted tenant. A refusal to another company says `not found or not allowed` and status 404, never "that belongs to Lahore Foods".
- Every deny and every needs-approval is a row in `decisions`, with the IDs you have.
- `authorize` runs before every tool, in one place (wrap the tools; do not add checks inside each tool).
- A fallback model comes from the same filtered list as the primary. Never add a model the tenant's rules do not allow.
- Do not change the files the lab ships: `src/ledger.ts`, `src/db.ts`, `src/recorded.ts`, `src/fixtures.ts`, `src/accounting.ts`, `src/test-clock.ts`, `src/model.ts`, `fixtures/`, `golden/`, `migrations/0005_platform_seed.sql`, `tests/helpers.ts`, `tests/recon-helpers.ts`, `tests/platform-helpers.ts`, `tests/golden.test.ts`, `tests/batch.test.ts`, `tests/kit35.test.ts`, `scripts/`. You may add to `src/contract.ts`; keep what is in it.

## The contract the shipped files expect

**Users** (in the seed). Sessions are a Bearer token: `sign({ kind: "session", user, exp }, APPROVAL_SECRET)` with `src/sign.ts`. Export `signIn(env, user)` from `src/platform.ts`; the test helpers and `scripts/lab.mjs` use it.

| User | Tenant | Role |
| --- | --- | --- |
| `sam@acme.example` | `acme` | `ap-clerk` |
| `ana@acme.example` | `acme` | `ap-manager` |
| `ayesha@lahorefoods.example` | `lahore-foods` | `ap-clerk` |
| `ops@brightline.example` | `brightline` | `admin` |

**Postgres.** Write `migrations/0004_platform.sql`, then list it and the shipped `0005_platform_seed.sql` in `src/migrations.ts`. The seed names these columns; you may add more.

| Table | Columns the seed and tests use |
| --- | --- |
| `tenants` | `id`, `name`, `regions` (jsonb, such as `["us"]`) |
| `users` | `id`, `tenant_id`, `role` |
| `contracts` | `id`, `tenant_id`, `body` (jsonb: the role contract, as in 35.5) |
| `platform_workers` | `id`, `tenant_id`, `role`, `status` (`active`, `suspended`, `retired`), `current_version` |
| `worker_versions` | `worker_id`, `version`, `contract_id`, `release`, `created_by` |
| `assignments` | `id`, `tenant_id`, `worker_id`, `worker_version`, `idem_key` (unique per tenant), `kind`, `subject`, `correlation_id`, `conversation`, `status`, `created_at` |
| `usage` | `id`, `tenant_id`, `worker_id`, `assignment_id`, `correlation_id`, `activity`, `model`, `input_tokens`, `output_tokens`, `cost_usd`, `at` |
| `decisions` | `id`, `tenant_id`, `worker_id`, `assignment_id`, `correlation_id`, `action`, `result` (`deny`, `needs_approval`, `paid`), `reason`, `at` |
| `model_registry` | `id`, `provider`, `route`, `region`, `price_in`, `price_out` (dollars per million tokens), `context_limit`, `scores` (jsonb per activity), `data_classes` (jsonb), `status` (`active`, `probation`, `withdrawn`) |

The seed holds two client companies (Acme: `["us"]` only; Lahore Foods: any region), their contracts (`ap-rc-3-acme`: $5,000 per invoice, $25,000 a day; `ap-rc-3-lahore`: $2,000 and $8,000), Brightline's own worker `brightline-ap`, and five models (one withdrawn).

**Routes** (`/platform/...` needs a session; no session gives 401):

| Route | Does |
| --- | --- |
| `GET /platform/workers` | the tenant's own workers: `[{ id, role, status, current_version }]` |
| `POST /platform/workers` `{ id, contractId }` | create a worker with version 1; the contract must be the tenant's |
| `GET /platform/workers/:id` | one worker, or 404 |
| `POST /platform/workers/:id/suspend` (`resume`, `retire`, `versions` `{ contractId }`) | change it; `retired` is final (409) |
| `POST /platform/assignments` `{ workerId, subject, idemKey }` | the assignment row plus `created: true/false`; 409 if the worker is not active |
| `GET /c/:conversation/...` | a conversation bound to a tenant answers only that tenant's users (404 otherwise) |
| `GET /files/<tenant>/<assignment>/<file>` | from R2 binding `FILES`, only under the session's own tenant prefix |
| `GET /search?q=` | the tenant's own invoice IDs only (`accounting.search(tenant, q)`) |
| `GET /trace/:correlationId` | `{ rows: [{ at, what, detail, costUsd }], totalUsd }`, own tenant only (`{ error: "not found" }` otherwise) |
| `POST /admin/delete/:assignmentId` | admin only (403): `{ deleted, log }` |
| `GET /admin/prove?ids=<json>&strings=a\|b` | admin only: `{ ok, found: [], notSearched: [...] }` |
| `GET /admin/inspect/:conversation?strings=` | admin only: `{ rows, tables, alarm, mentions }` |

An assignment's conversation is named `<tenant>-<assignmentId>` and its correlation ID `corr-…`. The control plane binds the conversation to its trusted context (`{ tenantId, workerId, workerVersion, assignmentId, correlationId }`), then submits `Pay invoice <subject>` with the assignment ID as the operation ID. The tests read `trace` row kinds `assignment`, `model:conversation`, `decision:paid` and `process:started`.

**Decision `action` names** the tests look for: `route:control-plane:<action>`, `route:assignment`, `route:conversation`, `route:file`, `route:<activity>` (the router), `tool:<name>`, `process:<name>`, and `paid` (its `reason` is the amount, for the daily limit).

**`src/contract.ts`**: `authorize(env, action, ctx)` returns `{ result: "allow" | "deny" | "needs_approval", reason }`. `action` is `{ kind: "tool" | "process" | "step", name, tenantId?, amountUsd?, approved? }`. The reasons the recorded answers and tests read:

- `wrong tenant: this worker serves acme, not lahore-foods`
- `<tool> is not in this worker's contract`
- `over the $5000 limit per invoice for this worker; a person must post it` (checked on `request_approval` too, so Ana is not asked)
- `needs approval by ap-manager first (over $500)`

A refused tool returns the text `Refused: <reason>`; the recorded answers reply `Not done. Refused: …`.

**`src/router.ts`**: `route(env, activity, tenantId, dataClass)` returns `{ ok: true, primary, fallbacks }` or `{ ok: false, reason }`. Activities: `extract`, `judge`, `exception`; minimum scores 0.9, 0.85, 0.95. `callCost(model, { input, output })`, `gatewayPlan(route, metadata)` → `[{ provider, route, model, metadata }]`, `callRouted(env, activity, ctx, dataClass, call)`, and `planContext(activity, items)` → `{ kept, dropped, tokens }` or `{ escalate: { to: "larger-budget", activity } | { to: "person" } }`. Budgets: extract 4,000 tokens, judge 16,000, exception 32,000.

**Fixtures** for Task 5: `fixtures/platform/golden20.json` (8 extract, 8 judge, 4 exception), `answers.json` (each registry model's recorded answer to each question, and the typical `usage` per activity), `month-300.json` (300 invoices per tenant: `clear`, `unclear` or `exception`). For Task 7: `openai-answers.json`.

## Tasks

### Task 1
The learner writes `spec-platform.md`. If asked, check it: it says where the tenant comes from, it has the five failure tests, each tenant's regions, and two contracts with different limits.

### Task 2 (Steps 1 and 2)
The five failure tests first, as in 35.3. Then the tables, the routes, sessions and assignments. Suspending a worker revokes it in its coordinator (`coordinator(env, workerId)`), so an open conversation stops at its next consequential step.

### Task 3 (Step 3)
Tests first: Acme's extraction never goes to a Singapore model; Lahore Foods' does; a withdrawn model is never chosen; when every allowed model fails, the call is refused and recorded; a data class no model may see is refused. Then `src/router.ts`.

### Task 4 (Steps 4, 5 and 6)
`authorize` and the tool wrapper, with the tests from 35.5. Then `planContext`. Then a usage row for every model call with all the IDs, and the `/trace` route. The Workflow's steps and the start of a process are authorized too.

### Task 5
`tests/routing.test.ts` and `docs/routing-report.md`, as the learner asks. Report what you measured, including any result the learner did not expect.

### Task 6 (Steps 7 and 8)
The walls test from 35.7, every route and the poisoned invoice (`INV-A2099`). Then `src/deletion.ts`: delete following the lineage (Postgres, R2, Workflow instances, the coordinator's reservations, the conversation's object in the tested order: dispose, disable alarms, delete all, delete alarm), and a separate proof that searches every store itself. The proof must say what it cannot search: AI Gateway logs.

### Task 7 (optional)
One registry row for the OpenAI model in `fixtures/platform/openai-answers.json`, and its answers. Change nothing else.
