# Lab 41, Task 0: answer key

**How this key is used.** Read it only after you have run Task 0 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Every test from Labs 32 to 40 passes (132). In the kit, the Task 1 to 5 tests fail, each with "device/rules not found: Task 1 makes the crate" (once Task 1 is built, Tasks 4 and 5 fail with "laptop-board not found" until Task 4); Task 6's is skipped. `cargo test` in `device/` fails because `device/rules/Cargo.toml` does not exist. Rust 1.85 or newer is reported.
**Checks.**
1. The learner names which task builds what each failing test needs (Task 1: the crate and the limits file; Task 2: the rules; Task 3: the latch; Task 4: the board; Task 5: the day).
2. Nothing was changed in the folder (`git status` clean apart from `NOTES.md`; `device/target/` is ignored).
**Never a deduction.** A newer Rust version than the README names.
