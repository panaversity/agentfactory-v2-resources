# Lab 42, Task 6: answer key

**How this key is used.** Read it only after you have run Task 6 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** The driver, `reference.yaml` with a page for every limit, and contract tests that the chiller passes with the cold room's suite. The manual's two easy-to-miss limits: the lowest setpoint is -35 °C (page 7), not the -40 °C shown in the specification table on page 2, which is the cabinet's rating; and the door must stay shut for the whole cycle (page 9), with no early release, so `door_release_after_min` (listed on page 4) must stay empty; page 9's 10-minute release is for service engineers only. The kit's Task 6 test checks both against the manual, and the cycle's 30 to 240 minutes (page 8). For every difference the learner fixed the reference file and added a test just past the manual's limit (for example -36 °C refused).
**Checks.**
1. Every limit cites a page.
2. Both easy-to-miss limits match the manual.
3. A status file older than 60 s makes the chiller offline.
4. `NOTES.md` says how many differences the learner found before the kit did.
**Never a deduction.** Finding fewer than two before the kit, if `NOTES.md` says so honestly.
