# Task 2. Web events and the schedule

**What the endpoint does before it replies:** it checks the signature and puts the event on the queue. Nothing else. It does not call the worker, the model or the database, so it replies in milliseconds and never times out the sender.

Results (`solution/tests/events.test.ts`):
- A wrong signature gives 401.
- The same event three times: `web_events` shows `routed` with `attempts: 3`, and the ledger has one post.
- A crash after recording: the row stays `seen`, the queue retries, and the second delivery routes it. Pi drops a repeated operation ID, so routing twice is safe.
- The schedule at 12:00 UTC on 1 December starts `recon-acme-2026-11` (06:00 in Chicago). The same time again starts nothing new. Lahore Foods starts at 01:00 UTC (06:00 in Karachi).
