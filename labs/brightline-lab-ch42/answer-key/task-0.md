# Lab 42, Task 0: answer key

**How this key is used.** Read it only after you have run Task 0 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Labs 32 to 41 pass (138 tests). The kit's 11 tests for Tasks 1 to 6 fail (no link, no twin, no gap handling, no reference file, no adapter, no chiller driver); Task 7 is skipped (1).
**Checks.**
1. Task 1's two tests and the device's side of Task 3 need only the device and the kit's own server (`device/kit42`), never the twin: they fail because the laptop board still refuses to run without `--no-network`. Task 2's three tests and the twin's side of Task 3 (two tests) need the twin, in the Workers runtime. Task 4 needs both, because the twin and the device read the one reference file. Tasks 5 and 6 need neither: they are the worker's `src/devices/`. Task 7 needs a deployed twin.
**Never a deduction.** Running `cargo test` as well.
