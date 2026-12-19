# Lab 41, Task 5: answer key

**How this key is used.** Read it only after you have run Task 5 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** From the log: the compressor goes to full at the first reading above 5.0 °C (5.1 °C at 11:20) and is released, back to `on`, at the first below 4.0 °C (3.9 °C at 12:05); those are its only two changes, and it is never off. The 11:30 "off" from Farah Malik (`cmd-1130-farah`) is refused with the room at 5.6 °C, quoting 5.0 °C: "rule 2: the room passed 5.0 °C (room at 5.6 °C), so the compressor runs at full and may not be switched off until the room is below 4.0 °C". The door is open from 11:05 to 11:13, so the buzzer sounds at 11:07, 11:09 and 11:11, three times, each off 10 seconds later. At 15:00 Kamran's stop sets the stop state: the fan goes off (the buzzer was already off and the compressor stays on, as the 15:00 report line says), and the latch is saved. The 15:20 fan command (`cmd-1520-restart-fan`) is refused, "stop latched". No fault. No network was used. The room peaks at 5.5 °C (11:25 to 11:27).
**Checks.**
1. The learner's summary uses only what the log shows.
2. The buzzer count matches the log; if the prediction was wrong, `NOTES.md` says whether the rule or the reading of it was wrong.
**Never a deduction.** A prediction that was wrong, if the learner explains why.
