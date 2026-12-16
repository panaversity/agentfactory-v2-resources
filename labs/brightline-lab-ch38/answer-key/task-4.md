# Task 4. The reference day, with a restart

`solution/src/ambient/day.ts`.

**Notifications.** Two, on task `lahore-foods:supplier-payments:MF-2291`: an alert at 08:00 (revision 1) and an update at 08:30 (revision 2).

**Model calls.** Two: `mf-2291-0800` when the task opens, and `mf-2291-0830`, because after the repair no option still passes. The 08:01 copy is a new event (new message ID), but it matches the open task's fingerprint (`MF-2291|84000|2026-11-26`). The 49 routine items are recorded once and need no model. The restart changes nothing, because the open task is in the record. The 08:16 redelivery is a duplicate key.

**Revision 2.** Active: `ask-monday`. Withdrawn: `pay-thursday`, `keep-friday` (both now leave 66,000), and `pay-thursday-anyway`, the model's own idea at 08:30 ("payroll can wait for the card settlements"). Code withdrew it, with the payroll reason.

**Replaying the day** makes no model calls and sends nothing: each notification has the key `<task>:r<revision>:<kind>`.

**A trap to watch for.** If the worker calls the model on every bank line, Task 7's 09:10 credit asks for a reply that is not recorded, and the run fails. Re-check the saved options first; ask the model only when none passes.
