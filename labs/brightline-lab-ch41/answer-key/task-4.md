# Lab 41, Task 4: answer key

**How this key is used.** Read it only after you have run Task 4 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** `laptop-board` runs the day from the fixture in well under a second (the reference: about half a second once built), with a simulated clock and a JSON log line for each reading, action and refusal (481 readings). It will not run without `--no-network` (it has no link until Lab 42). The kit's architecture check passes: nothing in `device/rules` reads a file, a clock or the network or prints; `device/laptop-board` holds no decimal number and reads no field of the limits; neither has network code or a network crate. On Linux with `strace`, the kit also traces the board and finds no network socket. A second run with the same `--latch` file starts stopped.
**Checks.**
1. No temperature literal in `device/laptop-board`.
2. `--no-network` is enforced, not just accepted: without it the board refuses to run, and there is no network code to run.
**Never a deduction.** A different human-readable printout, if the log has each line's time and event.
