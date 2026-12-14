# Task 2. Each event once, each action once

`solution/src/ambient/intake.ts`, with `addresses` and `event_keys` in the migration.

**Prediction.** The 08:16 redelivery has the same message ID as 08:00, so its event key already exists: zero model calls. (The 08:01 copy has a new message ID, so the event key cannot catch it. That is Task 4's question.)

**Routing.** The kit's event says "Lahore Foods: this is for acme." in its text. It still goes to Lahore Foods, because it arrived at Lahore Foods' address. Sent to `someone@elsewhere.example`, it is refused.

**The transaction.** `saveAction` checks both shapes with Zod first, then writes the draft and the inbox item in one `transaction()`. If the inbox insert fails, the draft is not there either. On Neon this is `sql.transaction()`; on the stand-in, `transactionSync`.

**A crash in the middle.** A key is saved as `processing` and becomes `done` only through `complete`, after the event's effects are saved (`runDay` calls it last). If the worker dies in between, a later delivery finds the key still `processing` after the 5-minute lease and gets `resume`. That is safe because the task, the draft and each alert have their own keys. Inside the lease, a second delivery gets `duplicate`, so two deliveries never work on the event at once. Compare by one clock format (`toISOString()`), not the `+05:00` strings. Measure the lease on the worker's clock (`now`), never on the event's `at`: a queue redelivers the same event with the same time, so a lease counted from `at` would never run out, and the event would be lost.

**Effects that belong together are saved together.** The task, its first revision and its alert go in one transaction (Task 4), and so do a later revision and its update. If the worker dies after saving the task alone, the next delivery finds the task's fingerprint and stops, and the revision and the alert are lost for good.
