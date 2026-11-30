# Task 5. A long wait, an approval and a rejection

- After restarting `npm run dev`, `npm run process` still shows `waiting_review`, and the Workflow `running`.
- `npm run review -- recon-acme-2026-11 yes`: the report is published once, and the conversation that started it gets "Reconciliation recon-acme-2026-11: published. approved by ana.morales and published: 24 matched, 2 exceptions, 0 need a person."
- Lahore Foods, rejected with a reason: nothing is published, and the conversation repeats "rejected by ana.morales: <your reason>".
- **The first review link again:** `{"error": "link already used"}`. The endpoint claims the link before it sends the event, so a second click never reaches the Workflow.
