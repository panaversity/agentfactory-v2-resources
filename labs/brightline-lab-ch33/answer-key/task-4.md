# Task 4. Crash it yourself

With `npm run dev` in one terminal:

```
npm run crash
npm run send -- "Pay invoice INV-2102"
npm run ledger
```

You should see one post for INV-2102 and `postCalls: 2`. The object died after the first call. Its alarm restarted it, Pi replayed `post_invoice`, and `api.memo` gave back the same key, so the ledger posted nothing new. The reply ends with "already posted".

**The prediction.** If the crash comes *before* the ledger call, the ledger shows **one** call: the first run never reached it, and the replay makes the only call. The test is `1b` in `solution/tests/failure.test.ts`: restart the object after `submit` and before the post, then expect one post and one call.
