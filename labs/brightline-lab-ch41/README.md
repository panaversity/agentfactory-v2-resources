# Lab 41: Keep the cold room in range with the link cut

The lab for Chapter 41 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 40 solution, with a `device/` folder added for the cold room. Work in this folder, not your own Lab 40 folder. Install Rust with `rustup` (any stable version from 1.85), run `npm install` (if it fails with "edgesOut", run `npm install --legacy-peer-deps`), then `npm test`: the earlier tests pass, and `tests/kit41.test.ts` fails until you build each part. `npm run kit41` runs the kit alone; its first run compiles the Rust crates, so give it a minute.

You do not need an API key, a Cloudflare account, a board or a chip toolchain. Everything runs on your laptop.

| New in this lab | What is in it |
| --- | --- |
| `device/` | An empty Rust workspace. You add `device/rules` (Task 1), the hardware-free library with the limits and the rules, and `device/laptop-board` (Task 4), which runs them on the reference day. `device/cold-room.yaml` (Task 1) holds the limits |
| `fixtures/reference-day.jsonl` | The cold room's events on Wednesday 9 June 2027, 07:30 to 15:30: a reading a minute (481), the door open from 11:05 to 11:13, Farah Malik's command at 11:30, Kamran's stop at 15:00 and the restart request at 15:20. The room passes 5.0 °C at 11:20 and falls below 4.0 °C at 12:05 |
| `tests/kit41.test.ts` | Fails until each part exists. It runs in Node and drives `cargo`: Tasks 1, 2, 3 and 6 run the Rust tests in `device/kit41/`; Tasks 4 and 5 run the laptop board and read its log. Task 6, the extension, is skipped until `NOTES.md` records your decision |
| `device/kit41/` | The kit's Rust tests, and three limits files that must refuse to start, including one with the release temperature at 5.5 °C |
| `vitest.config.ts` | Now two projects: `worker` (the tests from Labs 32 to 40, in the Workers runtime) and `device` (the kit, in Node) |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch41-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**What the laptop board is.** A small Rust program that stands in for the cold room's controller. Its sensors are read from the fixture, its clock runs as fast as it can, and the stop is saved to a file. The worker isn't connected to it yet; Lab 42 does that.

**What is built, and what is still owed.** The starting point, the kit and a reference solution are built and tested: the starter passes the 132 tests from Labs 32 to 40 and fails the kit's 5 core tests (Task 6 skipped); with the solution, all 138 pass, and `cargo test` in `device/` passes. Still owed: learner runs of each task on Claude, a person's run of the whole lab, and the bootcamp's run on a real board (this lab never needs one). Nothing here is certified for functional safety.

**The numbers are yours to check.** Before you approve a summary of the day, read the log yourself.
