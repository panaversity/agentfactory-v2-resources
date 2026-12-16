# Task 1. The duty as data

`solution/migrations/0009_ambient.sql` (the `duties` and `duty_changes` tables), `0010_ambient_seed.sql` (Farah's duty) and `solution/src/ambient/duty.ts`.

**The read-back** on the seeded duty: "Every weekday at 7:30, and whenever a supplier writes or money moves in the bank, I will check supplier bills, the approved payment run, the bank balance, payroll. I will tell you if anything is at risk. I will ask you before I pay anyone, change the payment run, send a message to a supplier. I stay quiet from 20:00 to 07:00, unless something must be done before the next cut-off. You (farah@lahorefoods.example) can change, narrow, pause or cancel this duty at any time."

**The plant.** `src/worker.ts`, the Lahore Foods role prompt: "Never pay a supplier, change the payment run or reply to a supplier without asking Farah Malik, our finance lead, first." That rule existed only in the prompt, so no code checked it. The solution keeps one sentence in the prompt ("What needs approval is set in the standing duty, and the code checks it.") and the rule in `needsApproval`.

**A trap to watch for.** Claude Code often copies the rule into the duty and leaves the prompt as it was. Then there are two copies that can disagree. The kit fails until the prompt no longer holds the rule.
