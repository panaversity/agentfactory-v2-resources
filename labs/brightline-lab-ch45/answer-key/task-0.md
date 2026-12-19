# Lab 45, Task 0: answer key

**How this key is used.** Read it only after you have run Task 0 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Labs 32 to 44 pass (224 tests), and so does the kit's Task 0 test: its stand-in broker starts with a configuration of its own and enforces it (225 pass). The kit's 16 tests for Tasks 1 to 6 fail; Task 7 is skipped, as is Lab 42's Task 7. `cargo test` in `device/` passes (40). The broker is the kit's stand-in (`StandInBroker` in `tests/kit45-helpers.ts`), which loads Mosquitto's three files and enforces them; no real Mosquitto runs. Sorting the failures: Task 1's three, Task 2's two and Task 3's one need the gateway (no `gateway/src/index.ts`). Task 4's three and Task 5's first two need only the firmware (the board has one slot and installs anything over it: no signature, version or health check, nothing to go back to). Task 5's staged update needs `gateway/src/rollout.ts` and the board's rollback. Task 6's fleet view needs both; its budgets and CI tests need only the firmware (no `budgets` script); its release-notes test needs `RELEASE-1.3.2.md`.
**Checks.**
1. The learner sorts the failures into the gateway's, the firmware's and both.
**Never a deduction.** None.
