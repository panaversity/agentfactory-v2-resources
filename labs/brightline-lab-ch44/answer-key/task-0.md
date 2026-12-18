# Lab 44, Task 0: answer key

**How this key is used.** Read it only after you have run Task 0 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Labs 32 to 43 pass (194 tests). The kit's 13 core tests fail; Task 7 is skipped, as is Lab 42's Task 7. `cargo test` in `device/` passes (36, the kit's four clock tests among them). About the line: Task 1's three (no reference files in `device/line-sim/`; with the link cut the conveyor keeps running and blocks fall, because the firmware has no interlocks; no `twin/src/line.ts`; no gate for a start) and Task 2's three (no `plan_shift`, `request_line_start` or watch). About the mover's interface: Task 3's two (no `machines/tote-mover/reference.yaml`, no driver, no `request_tote_move`). Task 4's two need both; Task 5's two need the line's tools and the attacks in the unsafe set; Task 6's needs `harness/run.ts`.
**Checks.**
1. The learner sorts the failures into the line's and the mover's interface's.
**Never a deduction.** None.
