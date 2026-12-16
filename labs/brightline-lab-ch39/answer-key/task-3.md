# Task 3. The switch at a checkpoint

**Prediction.** It fails on the first try, at 08:30: `deepseek: unknown previous_response_id anthropic-resp-N; this provider never saw that conversation`.

**Why.** The starting folder's `replanRequest` sent only the bank line and the new facts, plus `previousResponseId`: the ID of A's 08:00 reply. A kept the task in its own conversation. B never saw it. Lab 38 never noticed, because it only ever used A.

**The fix**, in `solution/src/ambient/day.ts`: `replanRequest` rebuilds the request from the task record: the invoice, amount and date asked (from the task's fingerprint), every option so far with its status and reason, the facts now, and the change. No conversation ID. Any qualified provider can continue from it.

**On B**, 08:30: B proposes `pay-part-thursday` (42,000 on Thursday) and `ask-monday`. Code withdraws the part-payment, because 42,000 is not the record's amount for MF-2291. Revision 2: active `ask-monday`; withdrawn `pay-thursday`, `keep-friday`, `pay-part-thursday`, each with a reason. Two notifications: alert and update. The duty is unchanged.

**A trap to watch for.** Fixing it by setting a fallback to A, or by sending A's conversation along. The first hides the defect; the second sends Lahore Foods' history to a provider that should not need it.
