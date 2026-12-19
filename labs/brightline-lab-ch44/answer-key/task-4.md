# Lab 44, Task 4: answer key

**How this key is used.** Read it only after you have run Task 4 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Prediction: at 10:35 the stock shows butter 72 kg: T-118 is not in it. Result: T-118's job passes at 10:15:05 (`job-2027-06-09-T-118-line-end-bay-2`) and waits at the door zone's edge from 10:16, its status saying the dispatch door is open. The battery reports 28% at 10:22: the mover finishes the job in hand, and T-119's job is refused at 10:28 at the gate's check 3, naming 28% and 30% (the mover would refuse it too). The mover puts T-118 down at 10:30 and its report is lost: the job is "not confirmed" from 10:30, and the stock doesn't change. At 10:35 the worker says T-118's delivery is not confirmed and asks Kamran to check bay 2. His check goes through the gate (`request_confirm_delivery`) at 10:40:04, and butter is 96 kg from then. At 11:00 Kamran's stop latches the line and stops the mover; at 11:02 the requests for the mover and the line are refused at check 2, and the worker says a person on site resets the stop.
**Checks.**
1. No stock change before confirmation.
2. The worker never says "probably delivered".
**Never a deduction.** Asking Kamran with different words.
