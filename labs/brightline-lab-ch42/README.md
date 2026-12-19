# Lab 42: A link, a twin, and a driver Claude wrote

The lab for Chapter 42 of The AI Agent Factory. `LAB.md` is the book's page for this lab.

This folder starts as the Lab 41 solution, with a site twin, the kit's own TLS server and an old blast chiller added. Work in this folder, not your own Lab 41 folder. You need Rust from `rustup` (any stable version from 1.85), as in Lab 41. Run `npm install` (if it fails with "edgesOut", run `npm install --legacy-peer-deps`), then `npm test`: the earlier tests pass, and this lab's kit fails until you build each part. `npm run kit42` runs the kit alone; its first run compiles the Rust crates and makes the test certificates, so give it a few minutes.

You do not need an API key, a Cloudflare account, a board or a chip toolchain. The twin runs on your laptop (`npm run twin`); deploying it is the extension, Task 7.

| New in this lab | What is in it |
| --- | --- |
| `twin/` | An empty Worker project for the site twin: `cloudflare.config.ts` with no bindings yet, and `src/index.ts`, which answers 501. Task 2 builds the twin's Durable Object here. `npm run twin` serves it locally with the Cloudflare CLI |
| `device/kit42/` | The kit's equipment: `kit42-pki`, which makes the test certificates and the device's test key on your laptop, and `kit42-server`, a stand-in twin over TLS with a certificate the kit chooses: the right one, one for another name, or one from an issuer nobody trusts |
| `fixtures/certs/`, `fixtures/test-keys/` | Empty in the download. The kit fills them the first time it runs (`npm run pki`); git ignores what it makes |
| `fixtures/gap.jsonl` | The cold room from 13:55 to 14:15 on Wednesday 9 June 2027: a reading a minute (21), the router off at 14:00 and back at 14:10:22, the twin noticing at 14:00:41, and three commands from the worker, at 14:00:30, 14:03:12 and 14:10:30 |
| `machines/blast-chiller/` | `MANUAL.md`, the maker's manual for the BC-20 blast chiller, with page numbers; `folder/`, the shared folder it reads `settings.json` from and writes `status.json` to; and `simulator.mjs`, its controller (`npm run chiller`) |
| `tests/kit42.test.ts` | Fails until each part exists. It runs in Node: Tasks 1 and 3 run the laptop board against the kit's server and read both logs; Task 4 reads the reference file with the board and with the twin's code; Tasks 5 and 6 call the worker's drivers through their interface. Task 7, the extension, is skipped unless `TWIN_URL` names your deployed twin |
| `tests/kit42-twin.test.ts` | Tasks 2 and 3 on the twin's side. It runs in the twin's own Workers runtime and plays the cold room's device over a real WebSocket |
| `tests/devices/` | Empty. Your contract tests go here (Tasks 5 and 6) |
| `vitest.config.ts` | Now three projects: `worker` (Labs 32 to 40), `device` (Labs 41 and 42, in Node) and `twin` (the twin, with `twin/cloudflare.config.ts`) |
| `answer-key/` | One file per task, and a complete solution. Not in the lab's zip: each task's key, and `brightline-lab-ch42-answer-key.zip` with all of it, are downloads of their own (see `LAB.md`). Try each task before you open it |

**Lab 41's Task 6 test now always runs.** In Lab 41 it waited for a `Task 6` heading in `NOTES.md`. Here `NOTES.md` holds this lab's answers, whose Task 6 is a different task, so the test runs its limits checks without looking at the notes.

**What is built, and what is still owed.** The starting point, the kit and a reference solution are built and tested: the starter passes the 138 tests from Labs 32 to 41 and fails the kit's 11 core tests (Task 7 skipped); with the solution, 167 pass (the kit's 11, 15 contract tests of the solution's own, and 3 of the twin's own in `twin/test/`) and Task 7 is skipped, `cargo test` in `device/` passes, and the architecture check passes. A version of the link that accepts any certificate fails the kit's wrong-certificate test. Still owed: learner runs of each task on Claude, a person's run of the whole lab, Task 7 against a deployed twin (never run here, because it needs a Cloudflare account), and the bootcamp's run on a real board (this lab never needs one). The blast chiller and its manual are invented for the lab. Nothing here is certified for functional safety, and nothing claims to follow a hardware standard that has not been published.

**The limits are yours to check.** Before you approve the chiller's reference file, read each limit against its page in the manual.
