# Task 9. Make the second runtime do the work

`solution/src/runtime/openai/act.ts`, `solution/src/bricks/guard.ts`, `solution/migrations/0015_runtime_runs.sql`, and the guard call in `solution/src/runtime/pi/ap-worker.ts`.

| Invoice | What happens | Why |
| --- | --- | --- |
| INV-L2004, $150 | Posted, no approval | Under the role contract's $500 approval rule |
| INV-L2002, $1,900 | Refused | Over the contract's $1,500 limit per invoice. The guard says deny, so `needsApproval` is false and the tool returns the refusal: nobody is asked to approve a post the contract forbids |
| INV-A2001 (Acme) | Refused | Another company's invoice: the guard reads the tenant from the invoice record, not from the model's words |
| INV-L2001, $640 | Waits, then posts once | Needs approval by `ap-manager`. The saved run survives the restart; the WhatsApp "yes" is refused by `checkApproval`; the valid evidence approves; the crash after the ledger call is recovered by a resume that reuses the saved key |

**Your prediction.** The ledger posts INV-L2001 once. The resume after the crash needs nothing from Ana Morales: her approval is already in the run's row, and her evidence's nonce is already used, so asking for it again would fail anyway.

**The answer to the check.** Who approved, and for which action, is written before the run goes on, in the same transaction as the used nonce. If it were written only when the run finished, the crash would lose it, the resume would ask for evidence again, and the used nonce would refuse it: Ana would have to approve the same post a second time, for nothing. `needsApproval` asks the guard, so the role contract decides. A flag on the tool would ask for approval on $150 and on $1,900 alike, and would keep asking if the company moved the threshold.

**One guard, two runtimes.** `src/bricks/guard.ts` builds the action the same way for both runtimes and calls the same `authorize`. Pi's `guard()` now calls it too, which is why every Pi test still passes: the code moved, the rule did not.

**One transaction for the nonce and the approval.** `checkApproval` takes `also`: statements saved in the same transaction as the used nonce. The resume passes the update that writes `approved_hash` into the run's row. A crash can no longer use up Ana's evidence without the run knowing it was approved.

**An approval covers one action.** The row keeps the hash of the action Ana approved, and the guard treats a post as approved only if its own action hashes the same. An approval for INV-L2001 approves nothing else in that run.

**Why the state goes in the record.** The SDK's `RunState` is plain text. Kept in memory, it dies with the object on a restart (the kit calls `abortAllDurableObjects()` to prove this). Kept in `runtime_runs`, it waits for days at no cost and resumes in any request.

**The traps.**
- Claude Code sometimes leaves the tool's default `errorFunction`. The SDK then turns the crash into a tool result ("An error occurred..."), the model answers, and the run is marked done without its post being confirmed. Set `errorFunction: null` so a crash stops the run.
- A memo kept in a variable in the adapter gives a new key after the restart, and the ledger posts twice. The kit's last check catches it.
- Calling `checkApproval` again on every resume works until the crash, then refuses the used nonce. Check once; record the result.

**Capabilities now.** `toolsFromRegistry` and `authorizeBeforeTools` are guaranteed by the code; `durableWaits` and `crashResume` are measured by the kit's Task 9 test. Update `docs/compare.md`: which of your answers to Task 5 has changed?
