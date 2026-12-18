# Lab 45, Task 5: answer key

**How this key is used.** Read it only after you have run Task 5 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Prediction: compare each sensor with its possible range and with its last reading before the update. Health check: the sensor possible and close to before (the reference: within 2.0 °C), the link opens, `rules::self_test` passes, the stop latch reads; a failure, or a restart before the check passes, means the old version. 1.4.0 installed at 18:00:30, started on trial at 18:01:30; at 18:02 the check fails: "temperature 38.1 °C is not possible: it read 3.4 °C before the update, more than 2.0 °C away". 1.4.0's change is thermo 2.4.1 to 3.0.0, whose `read()` returns °F (3.4 °C is 38.1 °F). The board rolls back to 1.3.2 on its own, says why, and reads 3.4 °C again; no reading of 1.4.0's reaches the rules. The range check alone would have passed it: the sensor's possible range is −30 to 50 °C, so only "close to before" catches 38.1. A good build (1.4.1, with `.celsius()`) passes and only then marks itself good; a restart before its check, a link that doesn't open and an unreadable stop latch each bring back 1.3.2. The staged update: one board, a cold-room board (`cold-room-1` in the reference), receives 1.4.0; its rollback stops the update, saying why, and a person pressing next a day later is refused. For a healthy 1.4.1, next is refused two hours after the canary and accepted a day later, and it goes only to `cold-room-2`; Farah Malik can halt it. The fleet view's rollback note is Task 6's.
**Checks.**
1. Only the canary received 1.4.0.
2. The rollback reason names the reading and what it read before.
3. The learner says whether their predicted check would have caught it, and why a range check alone would not.
**Never a deduction.** A different "close to before" margin, if reasoned against the room's normal minute-to-minute change.
