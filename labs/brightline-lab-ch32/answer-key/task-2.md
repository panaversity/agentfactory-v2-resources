# Task 2. Build the worker on Pi Durable

Reference: `solution/src/pi-worker.ts`.

- **Where the registry is created:** `registry = createRegistry()` is a field of `ApWorker`. At module scope it would be shared by every conversation in the isolate.
- **Where the key is made:** `await api.memo("post.key", crypto.randomUUID(), context)`, before `ledger.post`. The first run saves the key; the replay after the crash gets the same one back.
- **`npm run crash`, then a send and an approval:** one post, two post calls. The object died after the first call, its alarm started it again, Pi replayed `post_invoice`, and the ledger saw the same key.
