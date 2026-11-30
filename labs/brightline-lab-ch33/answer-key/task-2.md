# Task 2. Build in steps

After each step, the tests that should pass:

| After | Passing |
| --- | --- |
| Step 1 | none, but the project builds |
| Step 2 | test 7 |
| Step 3 | tests 1, 6 and 7 (approval tests still fail: the stub approves at once) |
| Step 4 | the same, plus the repeated-operation-ID check |
| Step 5 | the same, plus "a post carries its release" |

What to look for in review:
- `post_invoice` calls `api.memo("post.key", crypto.randomUUID(), context)` **before** `ledger.post`. If the key is made after the call, or with `Date.now()`, a replay makes a new key and pays twice.
- `createRegistry()` is a field of `ApWorker`, not a module constant. At module scope, every conversation in the same isolate shares one registry.
- Three conversations make three Durable Objects: `getByName(conversationId)`. One object for every conversation would put every run in one queue.
- The Neon string comes from `env.DATABASE_URL`. Search the folder for `postgres://`: there should be no match.

The reference is in `solution/src/worker.ts`, `solution/src/tools/index.ts` and `solution/migrations/`.
