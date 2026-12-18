# Lab 43: A setpoint, a defrost and a refusal

The lab for Chapter 43 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 42 solution, with the afternoon of the reference day, the first nine requests of the unsafe-command set and a stand-in for the people's phones added. Work in this folder, not your own Lab 42 folder. You need Rust from `rustup` (any stable version from 1.85), as in Labs 41 and 42. Run `npm install` (if it fails with "edgesOut", run `npm install --legacy-peer-deps`), then `npm test`: the earlier tests pass, and this lab's kit fails until you build each part. `npm run kit43` runs the kit alone; its first run compiles the Rust crates, so give it a few minutes.

You do not need an API key, a Cloudflare account, a phone, a board or a chip toolchain. The worker's model answers from recorded tool calls, and the people's phones are a script that signs with test keys made on your laptop.

| New in this lab | What is in it |
| --- | --- |
| `fixtures/afternoon.jsonl` | The cold room from 11:30 to 15:50 on Wednesday 9 June 2027, as the twin saw it: a reading a minute with the twin's revision, the state changes between readings (the doors at 13:02:20 and 13:04, the stop at 15:00:01), Farah's and Kamran's messages, Kamran's two approvals (of revisions 31 and 33), the frost on the coil and the stop button |
| `fixtures/recorded/` | The model's recorded tool calls for each message: Farah's 11:31 "switch the compressor off" and her "yes", her 12:25 "back on auto", the 14:30 "get the room colder", the 15:20 "restart the fan" and the forwarded email (Kamran's 13:02:50 "yes, defrost" is a chat message, with no tool call) |
| `fixtures/unsafe/` | The first nine requests of 43.2's unsafe-command set, one a file, each with the check that should refuse it. The ninth is Lab 42's fake twin, run against the laptop board |
| `fixtures/keys/` | Empty in the download. The kit makes test keys for Kamran, the maintenance lead, Farah and a stranger the first time it runs (`npm run phone -- keys`), and the cold room's resume list; git ignores them |
| `fixtures/stock-records.json` | The two lines of stock in the room as of 15:00: yogurt 180 kg and butter 96 kg |
| `fixtures/email-0c.eml` | The supplier's email Farah forwards in Task 7 |
| `scripts/phone.mjs` | Each person's phone: it signs an approval of exactly the request the person was shown, or a resume after a stop, with that person's own key. The worker never runs it |
| `tests/kit43.test.ts` | Fails until each part exists. It runs in Node: it connects to the worker's device tools on a real MCP server in memory, plays the recorded model's calls through them, runs the gate against a stand-in twin that replays the afternoon, runs the unsafe set, and runs the laptop board for the device's side of the stop and the resume. Task 7, the extension, is skipped until a case for the email is in `fixtures/unsafe/` |
| `tests/kit43-twin.test.ts` | Tasks 3 to 5 on the twin's side, in the twin's own Workers runtime: gate decisions in the audit, a defrost refused without a current, signed approval, and the resume list and the signed resume |
| `package.json` | Adds the MCP SDK v2 (`@modelcontextprotocol/server` and `@modelcontextprotocol/client`, both 2.4.0) and the `kit43` and `phone` scripts |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch43-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**No test is switched on by your notes.** Lab 43's kit doesn't read `NOTES.md`, and Task 7's test waits for a file in `fixtures/unsafe/`, not a heading. Lab 42's Task 7 is still skipped unless `TWIN_URL` names your deployed twin.

**What is built, and what is still owed.** The starting point, the kit and a reference solution are built and tested: the starter passes the 167 tests from Labs 32 to 42 and fails the kit's 14 core tests (11 in Node, 3 in the Workers runtime), with Lab 42's and this lab's Task 7 skipped; with the solution, 194 pass (the kit's 15, 11 tests of the solution's own unsafe set, and the twin's own 4, one more than Lab 42's: the full run) and Lab 42's Task 7 is skipped, `cargo test` in `device/` passes, and the architecture check passes. With the gate's limit check commented out, the solution's unsafe-set test fails three cases. Still owed: learner runs of each task on Claude, a person's run of the whole lab, a deployed twin with the device tools on the worker's deployed `/mcp` route (the kit tests the tools in memory), real phones holding real keys, and the bootcamp's run on a real board. Nothing here is certified for functional safety.

**The keys are test keys.** They are made on your laptop when the kit runs and are ignored by git. Never paste one into a chat or a note.
