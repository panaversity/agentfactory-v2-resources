# Task 7. Revoke the worker

- The Workflow waiting for review: after you approve, `check the review` sees the flag and the run ends as `stopped`. Nothing is published.
- A new invoice event: `npm run event -- INV-2105` is accepted (200), and its row in `web_events` is `held`.
- A conversation asked to pay replies that the worker is revoked; the ledger has no post.

**Is anything lost?** No. `npm run revoke -- --undo` routes the held event, and the invoice is paid once. The stopped reconciliation is not restarted by itself: a person decides whether to run it again, with a new run number.
