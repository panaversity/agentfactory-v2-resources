# Lab 42: A link, a twin, and a driver Claude wrote

You are helping a learner with Lab 42 of The AI Agent Factory. Work only inside this folder. The folder starts as the Lab 41 solution, with `twin/` (an empty Worker project for the site twin), `device/kit42/` (the kit's own server and certificate maker), the gap fixture and the blast chiller's folder added. Do not copy the learner's own Lab 41 files over it. The learner decides who opens the link, what the twin keeps and refuses, and which limits are right; you build one task at a time and show what you changed.

## Pinned tools and packages

- The worker: as in Lab 41 (Pi Durable 1.8.0, `agents` 0.35.0, `@openai/agents` 0.22.0, Zod 4), plus `yaml` 2.9.1 for reading reference files. Add no other npm package. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.
- The twin: a second Worker in `twin/`, configured in `twin/cloudflare.config.ts` and run with the Cloudflare CLI (`cf` 1.0), with Zod 4 for its messages. No npm package of its own.
- The device: stable Rust 1.85 or newer. Lab 41's crates as they were. For the link, pinned with `=`: `rustls` 0.23.46 (no default features; `ring`, `std`, `tls12`), `rustls-native-certs` 0.8.5, `tungstenite` 0.30.0 (no default features; `handshake`), `ring` 0.17.14, `base64` 0.22.1 and `serde_json` 1.0.157. No async runtime. `device/kit42` uses the same, plus `rcgen` 0.13.2.

## Commands

Everything from Labs 33 to 41, plus:

- `npm run kit42`: runs this lab's kit alone: `tests/kit42.test.ts` in Node (the `device` project) and `tests/kit42-twin.test.ts` in the twin's own Workers runtime (the `twin` project in `vitest.config.ts`). The first run compiles the Rust crates and makes the test certificates, so give it a few minutes.
- `npm run pki`: makes the test certificates in `fixtures/certs/` and the device's test key in `fixtures/test-keys/`, if they are not there yet. The kit runs it too.
- `npm run twin`: serves the twin on your laptop with `cf dev` (from `twin/`).
- `npm run chiller`: runs the blast chiller's simulated controller every 30 seconds until stopped; `npm run chiller -- --once` runs one cycle. It reads `settings.json` and writes `status.json` in `machines/blast-chiller/folder/`.
- `npm run reference:cold-room`: generates `device/cold-room.reference.yaml` from `device/cold-room.yaml` (Task 4 writes the script).
- `npm run arch`: the architecture check.
- `cargo test` in `device/`: the libraries' own tests and Lab 41's kit tests.

## Rules

- **Network code lives in one crate.** The link (TLS, the certificate check, the key, the WebSocket) goes in its own crate in `device/` that the laptop board uses. `device/laptop-board` itself still has no network code and no network crate (Lab 41's kit checks), and still refuses to run unless told how: `--no-network` or `--twin`.
- **The certificate check is never turned off.** The device trusts the operating system's list plus the kit's test issuer, and nothing else. No verifier that accepts anything, not even for a test.
- **Identity comes from the key, never a message.** No message carries a device, site or company field. The twin is named from the enrollment behind the key.
- **Every limit is written once.** The cold room's limits are in `device/cold-room.yaml`; `device/cold-room.reference.yaml` is generated from it; the twin and the device read their limits from the reference file. No decimal number in the twin's code.
- **Refuse, never clamp**, as in Lab 41, in the twin and in every driver. A write past a limit is refused before it reaches the machine or its folder.
- **Only the adapter names the standard.** Nothing outside `src/devices/adapter/` names it, and nothing claims to be built on it or compliant with it: there is no published specification yet.
- **A limit from the manual cites its page.** Read the page before you write the limit; never take a limit from a table of ratings.
- Do not change the data and tests the lab ships: `fixtures/`, `tests/kit*.test.ts`, `tests/*helpers.ts`, `device/kit41/`, `device/kit42/`, `machines/blast-chiller/MANUAL.md` and `simulator.mjs`, and the earlier labs' files. The learner's answers in `NOTES.md` are theirs: ask, then write what they said. Never put a key in a file in this folder or in the chat; the test key is made by the kit and ignored by git.

## The data the lab ships

`fixtures/gap.jsonl`: the cold room from 13:55 to 14:15 on Wednesday 9 June 2027, Pakistan time, one event a line, each with `at`: `reading` (`celsius` and `mono_ms`, one a minute, 21 in all), `router` (`power` `off` at 14:00:00 and `on` at 14:10:22), `worker_command` (`id`, `target`, `value`, `decided_on_revision` and `expires_at`, at 14:00:30, 14:03:12 and 14:10:30) and `twin` (`event: "link_closed"` at 14:00:41, when the twin notices). `tools/brightline-lab-ch42/fixtures.py` in the labs repository makes it and checks its figures.

`machines/blast-chiller/`: `MANUAL.md`, the maker's manual with page numbers; `folder/settings.json` (what the controller is asked to do) and `folder/status.json` (what it last wrote, with `written_at`); and `simulator.mjs`, the controller, which refuses settings outside the manual and keeps the last good ones.

`device/kit42/`: the kit's equipment. `kit42-pki` makes the certificates (`fixtures/certs/README.md` lists them) and the device's key; `kit42-server` is a stand-in twin over TLS, with the certificate the kit chooses, that challenges the device, logs every message and answers pings.

## What the kit expects

### The link and the board (Tasks 1 and 3)

`cargo run -p laptop-board -- --twin wss://HOST[:PORT]/link [--key FILE] [--ca FILE] [--fixture FILE] [--reference FILE] [--log FILE] [--clock-skew-s N]`. The key defaults to `fixtures/test-keys/device.key.pem` (an Ed25519 private key, PEM); `--ca` adds one issuer to the system's list. `--no-network` runs as in Lab 41. The board understands the gap fixture's `router`, `worker_command` and `twin` lines.

On the link, in order: the twin sends a `challenge` with `body.nonce` (a string); the device sends `hello` with `body.signature`, its Ed25519 signature of the nonce's UTF-8 bytes, base64url without padding; the twin answers `welcome`; the device sends one `backlog` (`body.readings`: the readings it kept, oldest first, each in its own envelope; empty if none), then live messages. The key's id, in the link's URL as `?key=`, is the hex SHA-256 of the 32-byte raw public key.

Every message is the envelope of 42.1, exactly `{ type, seq, taken_at, mono_ms, body }`: `seq` rises by one for every message and every kept reading; `taken_at` is the device's time of day with its offset; `mono_ms` is its monotonic clock. Readings are `type: "reading"` with `body: { temp_c, door, compressor, fan, stop }`. No identity key anywhere. The ping and its answer are the fixed texts `{"type":"ping"}` and `{"type":"pong"}`, outside the envelope, every 20 seconds.

The log gains `link_open` and `link_refused` (`reason`, naming the certificate's problem); the reference also logs `link_lost`, `from_twin`, `dropped` and `unsent`. Against a wrong certificate: a refusal, no link, and every reading still logged.

### The site twin (Tasks 2 and 3)

`twin/cloudflare.config.ts` binds `SITE` (the Durable Object, SQLite storage) and `ENROLLMENT` (KV). An enrollment is `key:<keyId>` → `{ orgId, siteId, deviceId, publicKey }`, the public key as base64 SPKI. `GET /link?key=<keyId>` with `Upgrade: websocket` opens the link to the Durable Object named `org:<orgId>:site:<siteId>`; a key nobody enrolled gets a 4xx.

Its RPC methods: `snapshot()` → `{ name, revision, messages, devices: { [deviceId]: { online, reported, desired } }, audit: [{ kind, text, ... }] }` (`messages` counts the messages it woke for); `readings(deviceId)` → the stored readings, each with `taken_at`; `command({ id, device, target, value, decided_on_revision, expires_at })` → `{ accepted: true, revision }` or `{ accepted: false, reason }`; and `setClock(iso)`, which sets the twin's clock for the kit and works only when `TWIN_TEST_CLOCK` is `"on"` (the test project sets it; a deployed twin never has it). Audit kinds the kit reads: `refused`, `message_refused`, `gap` (with `from` and `to`) and `expired`. `desired[target]` has `value` and `status` (`expired` once it has).

### The reference file (Task 4)

`device/cold-room.reference.yaml`, generated by `scripts/cold-room-reference.mjs` (`--out FILE` writes elsewhere), with `compressor_off_only_at_or_below_c: 5.0` among its limits. `twin/src/limits.ts` exports `limitsFromReference(text)` and `checkLimits(limits, { target, value }, reported)`, which returns null or a reason quoting the limit. The board reads its limits from the reference file by default (`--reference FILE`; `--limits FILE` still takes Lab 41's file).

### The adapter and the drivers (Tasks 5 and 6)

`src/devices/adapter/index.ts`: the interface, `describe()`, `read()` (`{ at, values: { name: { value, unit } } }`), `write(name, value)` (`{ ok: true }` or `{ ok: false, reason }`) and `health()` (`{ online, reason }`), with a top comment that says "ready for" the standard and gives the date checked, 17 December 2026. `src/devices/cold-room/index.ts` exports `coldRoom({ twin, now })`, where `twin` has `snapshot()` and `command()`; `src/devices/blast-chiller/index.ts` exports `blastChiller({ folder, now })`. `machines/blast-chiller/reference.yaml` has `measures`, `adjustable` and `limits`, each limit with its `page`. The contract tests go in `tests/devices/`. `scripts/check-architecture.sh` fails, naming the file, when anything outside the adapter names the standard.

## Tasks

### Task 0
Install, run `npm run kit42`, and explain the failures: which need the twin and which only the device. Change nothing.

### Task 1
The link, in its own crate, from the learner's `NOTES.md`. Show the line that checks the certificate.

### Task 2
The site twin in `twin/`, run locally with `npm run twin`.

### Task 3
The gap: keep, send oldest first, store once, reconcile in the order of 42.3. Then the clock-skew check.

### Task 4
The reference file, generated, and read by both.

### Task 5
The adapter, the architecture check and the contract tests.

### Task 6
The chiller's driver, reference file and tests, from the manual. List every limit with its page, and stop.

### Task 7 (extension)
Deploy the twin to the learner's own account. Show each command before running it; the learner runs anything that needs a secret.
