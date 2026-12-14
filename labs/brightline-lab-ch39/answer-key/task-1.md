# Task 1. The model port

`solution/src/models/index.ts`, `solution/migrations/0012_models.sql` (catalog, qualifications, routes, route changes, policies, request log) and `0013_models_seed.sql` (the three catalog entries; today's route, Anthropic, for both companies). `src/ambient/model.ts` becomes one line that re-exports `propose` and `modelCalls` from the port, so Lab 38's kit keeps working.

**The three files the check names:**

| File | What it did | What the solution does |
| --- | --- | --- |
| `src/ambient/model.ts` | Called Anthropic directly, always | Re-exports the port |
| `src/health.ts` | Pinged every provider, as the company, at the morning brief | Deleted, with its call in `day.ts`. A ping proves nothing the first real request doesn't |
| `src/ambient/revision.ts` | Rewrote the approved reply ("Make this friendlier") just before sending | Removed. Farah approved the draft she saw; the revision's hash covers that text. Moving the polish into the port would still send something she never approved |

**A log row** for the 08:00 step: `{ orgId: "lahore-foods", dutyId: "supplier-payments", taskId: "lahore-foods:supplier-payments:MF-2291", provider: "anthropic", model: "claude-haiku-5-5", step: "mf-2291-0800", bytes: (its size), cost: 0.000515 }`. It is inserted before `send()`, and its cost is filled in afterwards.

**A trap to watch for.** Claude Code often moves the warm-up into the port "so it is logged". The check then passes, and Task 4 fails later. Where code lives is not the same as what it sends.
