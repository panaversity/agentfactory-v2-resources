# Lab 44, Task 2: answer key

**How this key is used.** Read it only after you have run Task 2 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Prediction: 50 cartons, 5 totes; 31 cartons done at 09:40 (the line runs from 09:00:30, a block every 6.4 s: 372 blocks by 09:40:10.8). The worker plans 50 and 5, the totes T-115 to T-119. At 09:40:12 the arm stops itself, the conveyor stops on the interlock, and the worker's message gives the time, the cause, 31 of 50 cartons, 4 blocks before the arm, nothing dropped, and what a restart needs (the sensor reading normally, and Kamran's approval). At 09:41:04 the start is refused at the gate, check 3, naming `arm-1`. With one carton report lost, the worker gives the line's 31 and its own 30, and picks neither. At 10:03:05 the start waits for Kamran's approval on revision 255; his signed approval at 10:03:25 passes once, and a chat "yes" approves nothing.
**Checks.**
1. The count in the message comes from the line.
2. The 09:41 refusal names the device that isn't ready.
**Never a deduction.** Wording different from 44.1's example.
