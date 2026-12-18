# Lab 41, Task 2: answer key

**How this key is used.** Read it only after you have run Task 2 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Prediction: at 4.6 then 4.7 °C with the compressor off, it stays off; at 4.6 °C with it at full, it stays at full. The rules are one pure function of state and event, `step()`. Tests: 4.6 °C both ways; 5.0 °C is not above 5.0 and 4.0 °C is not below 4.0; 5.1 °C goes to full; 3.9 °C releases it (back to `on`, normal cooling, not `off`); 60 °C and a 181-second-old reading go to the safe state with one fault, and so does a sensor silent for 181 seconds (not 180); "off" at 5.2 °C is refused with "5.0" in the reason and the compressor stays at full; a door open from 0 s buzzes at 120 s and 240 s, off by 130 s and 250 s; a command for a value the fan doesn't have is refused, not clamped.
**Checks.**
1. The 4.6 °C test checks both starting states.
2. The function reads no clock, file or network: time comes in on each event, and the board's `Tick` drives the timers.
3. A refused command's reason names the limit.
**Never a deduction.** Splitting the rules into several functions, if one entry point applies them in a fixed order.
