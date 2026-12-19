# Lab 41, Task 3: answer key

**How this key is used.** Read it only after you have run Task 3 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** The stop sets the stop state (fan and buzzer off, compressor cooling, and still at full if it was) and latches through the `LatchStore` trait, with a file-backed version in `device/laptop-board`. The kit restarts the device on the same store with the stop saved, and it comes back stopped; while latched, a command to start the fan is refused with "stop latched", and rule 1 still runs (5.1 °C sends the compressor to full). A reset clears it only on site and by a named person; not on site, or by nobody, is refused. If the save fails, the latch stays set in memory and a fault is reported. Task 4's kit test repeats the restart with the board and a latch file.
**Checks.**
1. The restart test passes.
2. The compressor keeps cooling through the stop.
3. The learner's answer about a failed save is "stays stopped and reports a fault".
**Never a deduction.** Saving the latch as JSON rather than a single byte.
