# Task 6. Two conversations, one month

One process, `recon-acme-2026-11`. One conversation replies "started recon-acme-2026-11", the other "recon-acme-2026-11 is already running; I did not start a second one". Both can ask "Where is November's reconciliation?" and get the same status, because both read the process record, not their own memory.

**If both replied "started":** still one process. When two `create` calls with the same ID arrive at the same moment, both can return without an error, as they do on the local runtime. Only one Workflow runs, but each conversation believes it started it. The fix is one insert in Postgres, with the event ID `recon-acme-2026-11:claimed` and `on conflict do nothing returning`: only the conversation that gets a row back says "started".

Reference: `claimStart` in `solution/src/process.ts`, and "both ask at once" in `solution/tests/handoff.test.ts`.
