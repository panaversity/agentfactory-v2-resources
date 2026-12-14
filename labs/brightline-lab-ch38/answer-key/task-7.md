# Task 7. An approval bound to a revision

`solution/src/ambient/revision.ts`, with `revision_approvals` and `outbox` in the migration.

**What is hashed.** The revision's active options, the draft reply and the facts. The 09:10 credit changes the balance from 150,000 to 170,000. The options Farah chooses from do not change, so she gets no new notification, but the facts do, so revision 3 has a new hash and her approval of revision 2 does not cover it.

**Why ask again when the plan got better?** Because she approved what she saw. The worker cannot know which number she relied on. Asking again costs her one tap; acting on something she did not see costs trust.

**Refused:** the WhatsApp message (not signed evidence), Ayesha's approval (not the duty's owner). **Sent:** one row, to `accounts@metroflour.example` from `ap-worker@lahore-foods.brightline.example`, with Monday's draft reply. Acting again returns `already-done`, because the outbox key `<task>:send` exists.

**The check and the send are one step.** `act` writes the outbox row with `insert ... select ... where exists`: the task must still be at the approved revision and the approval must still match its hash, inside the same transaction. If a new fact moved the task between the read and the write, nothing is written and Farah is asked again. The activity line is written only if the outbox row exists.
