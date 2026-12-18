# Lab 42, Task 4: answer key

**How this key is used.** Read it only after you have run Task 4 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** `cold-room.reference.yaml` generated from `cold-room.yaml`; the twin and `device/rules` read limits from it. Changing the off limit to 4.5 °C changes both refusals. No `5.0` literal left in the twin: the kit refuses any decimal number in `twin/src`'s code.
**Checks.**
1. One source for limits.
2. The kit's 4.5 °C test passes.
**Never a deduction.** Generating the other way round (yaml from the reference file), if there is one source.
