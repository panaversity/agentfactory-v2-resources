# Task 2. The control plane

**What good looks like:** `tests/kit35.test.ts` passes, and failure tests 1 to 4 pass (`solution/tests/platform.test.ts`).

**Every place the code reads a tenant ID** (in the reference):

| Where | From |
| --- | --- |
| `session()` in `src/platform.ts` | the `users` row of the signed-in user. The token holds only the user and its expiry |
| `ownWorker()` and every control-plane query | the session |
| `assign()` | the session; the new assignment row stores it |
| `bind()` in the conversation | the assignment row, once. A conversation keeps its first binding |
| The `/c/:id` guard | the conversation's binding, compared with the session |
| `guard()` before every tool | the conversation's binding. The tool's arguments only name what the worker wants to touch, which `authorize` then checks |

If you find a tenant read from `body.tenantId` or a URL, that is the bug this task is about.

**Suspending stops an open conversation** because suspend calls `revoke` on the worker's own coordinator (`coordinator(env, "ap-acme-2")`), and `post_invoice` checks the revoke flag at the step that acts (Lab 34). Test 2 approves the invoice after the suspension; the reply says the worker is revoked, and nothing is posted.

Reference: `solution/src/platform.ts`, `solution/migrations/0004_platform.sql`, `solution/tests/platform.test.ts`.
