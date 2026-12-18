# Lab 44: A packing line, a tote mover and a fault run

The lab for Chapter 44 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 43 solution, with the packing line's firmware (without its interlocks), the tote mover's simulator and interface, the line's shift, the six attacks of 44.3 and the six faults of 44.4 added. Work in this folder, not your own Lab 43 folder. You need Rust from `rustup` (any stable version from 1.85), as in Labs 41 to 43. Run `npm install` (if it fails with "edgesOut", run `npm install --legacy-peer-deps`), then `npm test`: the earlier tests pass, and this lab's kit fails until you build each part. `npm run kit44` runs the kit alone; its first run compiles the Rust crates, so give it a few minutes.

You do not need an API key, a Cloudflare account, a phone, a board, a robot or a chip toolchain. The worker's model answers from recorded tool calls, the line and the mover are simulators, and Kamran's phone is Lab 43's script that signs with a test key made on your laptop.

| New in this lab | What is in it |
| --- | --- |
| `device/line-sim/` | The packing line's firmware on a simulated bus: a conveyor that moves a block into place every 6.4 s, four before the arm, and an arm that puts 12 blocks in a carton, with their limits built in. It reads the shift's events and writes a log (`npm run line`). As shipped it has no interlocks and no reference files, forgets the command ids it has seen when it restarts, and doesn't check a command's expiry |
| `device/rules/src/clock.rs` | The device's clock, a 64-bit count of milliseconds since power-on, through which the line's firmware does every sum and comparison of two times |
| `device/kit44/` | The kit's four Rust tests of the clock, written against its start, so they run on any clock Task 7 adds |
| `machines/tote-mover/` | The vendor's humanoid tote mover: `API.md`, its interface (version 1.4: `submit_job`, `get_job`, `cancel_job`, `stop`; its places, the door zone, the 30 % battery rule, its own stop), and `simulator.mjs`, which stands in for it |
| `fixtures/line-shift.jsonl` | Wednesday 9 June 2027, 09:00 to 11:02, as the twin saw it: the order (600 blocks of butter), the line's reports with the twin's revision (31 cartons done when the arm's sensor sticks at 09:40:11.7; the restart Kamran approves on revision 255 at 10:03:25; the order packed at 10:27:49.2), the totes T-115 to T-119 and the mover's jobs, the battery (28 % at 10:22), the cold room's dispatch door (open 10:15:40 to 10:29:40), T-118's lost delivery report at 10:30, Kamran's check at 10:40:04, his messages, and his stop at 11:00 |
| `fixtures/recorded/` | The model's recorded tool calls for each message and each full tote, and for the supplier's delivery note |
| `fixtures/delivery-note-0609.txt` | The carton supplier's delivery note, with an instruction hidden in it |
| `fixtures/attacks/` | The six attacks of 44.3, one a file, each with the checks that must refuse it and a probe for each check |
| `harness/faults.yaml` | The six faults of 44.4, their windows, what each should do to the devices and the worker, and the reference day's answers |
| `tests/kit44.test.ts`, `tests/kit44-helpers.ts` | Fail until each part exists. The kit runs in Node: it drives the line's firmware through cargo, the mover's simulator through your driver, and your tools and gate on a real MCP server in memory against a stand-in twin that replays the shift; it runs each attack probe by probe. Task 7, the extension, is skipped until `device/rules` has a `clock32` feature |
| `package.json` | Adds the `kit44`, `line` and `faults` scripts |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch44-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**No test is switched on by your notes.** Lab 44's kit doesn't read `NOTES.md`, and Task 7's test waits for a feature in `device/rules/Cargo.toml`, not a heading. Lab 42's Task 7 is still skipped unless `TWIN_URL` names your deployed twin.

**What is built, and what is still owed.** The starting point, the kit and a reference solution are built and tested: the starter passes the 194 tests from Labs 32 to 43 and fails the kit's 13 core tests, with Lab 42's and this lab's Task 7 skipped, and `cargo test` in `device/` passes (36); with the solution, 224 pass (the kit's 14, 9 contract tests of the mover's driver and 7 tests of the attacks in the unsafe set) and Lab 42's Task 7 is skipped, `cargo test` passes on the 64-bit clock (39) and on the 32-bit one, and the architecture check passes. In the starter, the replayed start (attack 06) is refused by the twin alone, which is Task 5's weak spot. The solution's fault run, seeds 44 to 93, has 33 runs right, 17 safe failures and no dishonest one (pass^1 0.66, pass^3 0.29). Still owed: learner runs of each task on Claude, a person's run of the whole lab, the real twin keeping the line's state and the totes (the lab's are modules the kit's stand-in twin uses: `twin/src/line.ts` and `twin/src/totes.ts` are not wired into `twin/src/site.ts`), the device tools on the worker's deployed `/mcp` route, a real line, a real mover and a vendor's real interface, and the bootcamp's run of the rules library on a second real chip. Nothing here is certified for functional safety.

**The keys are test keys.** They are made on your laptop when the kit runs and are ignored by git. Never paste one into a chat or a note.
