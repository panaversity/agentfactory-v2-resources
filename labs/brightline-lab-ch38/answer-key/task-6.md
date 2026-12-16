# Task 6. The worker's own identity

`solution/src/ambient/identity.ts`, with `principals`, `limits`, `spend` and `activity` in the migration.

**The plant.** `src/ambient/model.ts` logged `{ apiKey, step }` on every call, "left in from debugging Lab 37's routing". The kit catches the key `sk-lab38-lahore-model-NEVER-LOG` in a log line. The fix logs the step only. Run the kit before fixing it, so you see the test fail for the right reason.

**An activity line** for the 08:30 update: `{ worker: "worker:lahore-foods:ap", orgId: "lahore-foods", dutyId: "supplier-payments", taskId: "lahore-foods:supplier-payments:MF-2291", revision: 2, kind: "notify", cost: 0.05 }`.

**Limits.** 0.20 + 0.20 = 0.40 passes; a third 0.20 would make 0.60, over the task limit of 0.50, so it is refused before it is spent, with one inbox item saying why. The day itself spends 0.10 of estimates (two model steps at 0.05).

**A trap to watch for.** Checking the limit after the call. Then the call that passes the limit has already been paid for.
