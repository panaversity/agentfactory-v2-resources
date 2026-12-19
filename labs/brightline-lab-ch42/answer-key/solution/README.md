# The complete solution

To see every test pass, unzip this key outside the lab folder, then from the lab folder (with the key's `answer-key/` folder copied next to it, or the paths changed to where you unzipped it):

```bash
cp -r answer-key/solution/device answer-key/solution/twin answer-key/solution/src answer-key/solution/tests answer-key/solution/scripts answer-key/solution/machines answer-key/solution/NOTES.md .
```

Use a plain `cp -r`, which gives each copied file a new time. A copy that keeps the key's old times (`cp -a`, or an unzip straight over the lab) can leave `cargo` using its earlier build of `device/rules`; if that happens, delete `device/target` and run again.

Then run `npm test` (or `npm run kit42` for this lab's kit alone), and `cargo test` in `device/`. The reference passes 167 tests and skips 1: the 138 from Labs 32 to 41, the kit's 11 (6 in Node, 5 in the Workers runtime), 15 contract tests of its own in `tests/devices/`, and 3 of the twin's own in `twin/test/` (what it refuses, and how). The skipped one is Task 7, which needs a deployed twin (`TWIN_URL`). `cargo test` in `device/` runs Lab 41's 14 kit tests, the rules library's 14 and the link's 2. `bash scripts/check-architecture.sh` passes.

To watch it run: `npm run twin` serves the twin on your laptop, and `npm run chiller -- --once` runs the chiller's simulator once.

It is one way to build the lab, not the only way:

- `device/link/`: the one crate with network code. `Link` opens one WebSocket over TLS (`rustls` and `tungstenite`), answers the twin's challenge with an Ed25519 signature from the device's key, and sends and receives the envelope. The certificate check is `ClientConfig::builder().with_root_certificates(roots)`, with the roots from the system's list plus the kit's test issuer.
- `device/laptop-board/`: `--no-network` (Lab 41's run) or `--twin URL`. With a twin it keeps readings while the link is down (`uplink.rs`), sends them oldest first in one `backlog` message after the welcome, pings every 20 seconds, and reconnects after 1, 2, 4 and up to 60 simulated seconds. The board itself still has no network code: it uses the link crate.
- `device/cold-room.yaml` gains a `describe:` section; `device/cold-room.reference.yaml` is generated from it by `scripts/cold-room-reference.mjs` (`npm run reference:cold-room`). `device/rules/src/reference.rs` reads the limits from the reference file, and the board reads that file by default.
- `twin/`: the Worker and the site twin. `src/index.ts` looks up the enrollment behind the device's key in KV and names the Durable Object `org:<orgId>:site:<siteId>` from it. `src/site.ts` keeps devices, desired state, readings, the revision and the audit in SQLite, uses the WebSocket Hibernation API with an automatic ping response, reconciles a backlog in the order of 42.3, and checks commands in this order: expired, stale revision, offline, stop latched, outside limits. `src/limits.ts` reads the reference file; no limit is written in the twin's code.
- `src/devices/adapter/`: the one interface (read, write, describe, health) and the only file that names the standard. `src/devices/cold-room/` and `src/devices/blast-chiller/` are the two drivers; `machines/blast-chiller/reference.yaml` holds the chiller's limits, each with its page.
- `tests/devices/`: the contract tests, written once in `contract.ts` and run against both drivers.
- `scripts/check-architecture.sh`: Lab 40's rule, plus the rule that only the adapter names the standard.

`NOTES.md` here is one learner's answers, for comparison.
