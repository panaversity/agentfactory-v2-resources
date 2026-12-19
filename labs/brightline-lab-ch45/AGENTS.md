# Lab 45: A site of many devices behind a gateway

You are helping a learner with Lab 45 of The AI Agent Factory, the last lab of Part V. Work only inside this folder. The folder starts as the Lab 44 solution, with Lahore Foods' whole warehouse added: the 24 enrolled devices (`fixtures/site.yaml`), Thursday's day (`fixtures/thursday.jsonl`), the dry store's simulated tags (`device/tag-sim/`), the cold-room board on a simulated flash (`device/cold-board/`, one slot, no checks), its firmware images (`firmware/`), the release-key script (`scripts/sign.mjs`), the cold room's six faults for the budgets and the kit. Do not copy the learner's own Lab 44 files over it. The learner decides what the gateway does and never does, what the store keeps when it is full, what the health check tests and what the release notes claim; you build one task at a time and show what you changed.

## Pinned tools and packages

- The worker and the twin: as in Lab 44. Add no npm package.
- The gateway (`gateway/`): TypeScript on Node 22.13 or later, with the packages the lab already has (`yaml` 2.9.1) and Node's own `node:sqlite`, `node:crypto` and `node:fs`. It runs on the laptop as a program standing in for the site's small Linux computer. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.
- The device: as in Lab 44. `device/cold-board` may use `rules`, `serde` 1.0.230, `serde_json` 1.0.157, `serde_yaml_ng` 0.10.0, `ring` 0.17.14 (to verify signatures only) and `base64` 0.22.1, pinned with `=`. Nothing else, and nothing that listens for a connection.

## Commands

Everything from Labs 33 to 44, plus:

- `npm run kit45`: runs this lab's kit alone, `tests/kit45.test.ts`, in Node (the `device` project). It drives `device/tag-sim` and `device/cold-board` through cargo, so its first run compiles the crates; give it a few minutes.
- `npm run tags -- --fixture FILE --keys DIR --out FILE [--from TIME] [--until TIME]`: the tags' broadcasts, each with its code. DIR must be outside the lab folder.
- `npm run cold-board -- --board DIR (flash ... | install ... | run ... | status)`: the cold-room board (below).
- `npm run sign -- new-key|sign|trust ...`: release keys, only in a folder outside the lab folder, signatures and trust lists.
- `npm run budgets` (Task 6 adds it): measures the cold-room board's budgets and fails when one is broken.
- `cargo test` in `device/`: the libraries' tests and the kits' Rust tests.

## Rules

- **The gateway passes messages; it never decides.** Limits, the gate and the stop stay where they were: on the devices and at the twin. Every device behind the gateway stays a device to the twin, with its own identity, readings and state: a board's payload keeps its own signature, and a tag's reading its own code.
- **Nothing unknown is trusted.** A device that isn't enrolled is never stored, forwarded or given a command: Kamran is asked once to enrol it or ignore it.
- **Readings are kept; commands never are.** Through an outage the gateway keeps every reading on disk, in order, with the device's own time, and deletes a batch only when the twin confirms it. A command is sent at once or refused (offline, expired, not enrolled); nothing stores or queues one. When the store is full, faults and alarms are never dropped, and every drop is recorded and shown at the twin.
- **Only signed and newer firmware.** A board installs an image only if it is signed with a key it trusts and newer than what it runs; a production board refuses anything a test key signed. A new version marks itself good only after its health check passes; otherwise the bootloader starts the old one. An update goes to a canary first, stops on a rollback, and goes on only when a person presses next.
- **No key in this folder or the chat.** Release keys, device keys and broker passwords are made at run time in folders outside the lab folder. The broker's files hold password hashes, never passwords. Kit Task 4 fails if any private key or release key is found in the folder.
- **Budgets change only on purpose.** A limit in `device/cold-board/budgets.yaml` changes with a reason and the person who decided it, never to let a change pass.
- **Nothing in this lab removes a check.** The unsafe-command set and the attacks keep passing.
- Do not change the data and tests the lab ships: `fixtures/` (including `site.yaml` and `thursday.jsonl`), `firmware/`, `harness/cold-room-faults.yaml`, `scripts/sign.mjs`, `device/tag-sim/`, `tests/kit*.test.ts`, `tests/*helpers.ts`, `device/kit41/`, `device/kit42/`, `device/kit44/` and the earlier labs' files. The learner's answers in `NOTES.md` are theirs: ask, then write what they said.

## The data the lab ships

All times are Thursday 10 June 2027, Pakistan time (`+05:00`), unless a file says otherwise. `tools/brightline-lab-ch45/fixtures.py` in the labs repository makes these files and checks their figures.

- `fixtures/site.yaml`: `site` (`lahore-wh1`), `org`, and `devices`, each `{ id, kind, via, area, firmware }`. `via` is `mqtt` (a board on the broker, with its own password and Ed25519 key), `ble` (a tag, with its own HMAC key) or `driver` (the blast chiller, read by Lab 42's driver from a shared folder). Topics are `site/lahore-wh1/dev/<device>/reading` and `.../cmd`.
- `fixtures/thursday.jsonl`: 06:00 to 18:30, one event a line, each with `at` and `type`: `mqtt` (`device`, `seq`, `reading`: values, `fw`, `free_kb`, `restarts_7d`, and `alarm`, `fault`, `last_restart` where they apply), `ble` (`tag`, `celsius`, `battery_pct`, `fw`, `seq`; the stranger is `tag-c4e7`, from 06:05:20), `chiller` (the chiller's status file), `link` (`up`: false at 14:00, true at 14:40), `command` (14:15, for `cold-room-2`, expiring 14:16), `gateway` (06:00) and `stage` (18:00, 1.4.0). Boards publish at :00, the line and the mover at :45, the tags at :20.
- `firmware/cold-room-<version>.json`: the images 1.3.1, 1.3.2 and 1.4.0, unsigned: `board`, `version`, `size_bytes`, `free_at_start_bytes`, `libraries`, `changes` and `code.read_temperature`. `firmware/README.md` has the thermo library's notes and 1.4.0's change.
- `harness/cold-room-faults.yaml`: the six faults the budgets are measured under, each added at a fixed time to `fixtures/reference-day.jsonl` (Wednesday, 07:30 to 15:30): the door held open, the sensor stale, an impossible reading, the link cut for 10 minutes, a power dip and the stop pressed and reset on site.

## What the kit calls

### The gateway (Tasks 1, 2, 3 and 6)

`gateway/src/index.ts` exports:

- `brokerConfig({ site, devices, passwords })`, which returns Mosquitto's three files, `{ conf, passwd, acl }`. The stand-in broker refuses a listener without `certfile` and `keyfile`, `allow_anonymous` other than `false`, and a missing `password_file` or `acl_file`. Password lines are `user:hash` (`$7$` PBKDF2-SHA512 or `$6$`), one for each `mqtt` device and one for `gateway`; ACL lines are Mosquitto's `user`, `topic` and `pattern` (`%u`).
- `createGateway({ site, dir, devices, broker, password, tagKey, key, twin, chillerFolder, ask, now, maxReadings? })`. `dir` is its folder on disk; `broker.connect(user, password)` returns `{ publish(topic, message), subscribe(filter, handler) }`; `tagKey(tag)` is an enrolled tag's key, or null; `key` is the gateway's Ed25519 private key; `twin.send({ gateway, body, signature })` takes a batch, `body` a JSON string `{ gateway, readings, gaps }` signed with `key`, and answers `{ confirmed, refused }`, or throws while the link is down; `ask(person, request)` asks a person (an enrolment request is `{ kind: "enrol", device, first_heard }`); `now()` is the time in ms. A reading sent to the twin is `{ id: "<device>@<at>", device, via, at, data }`: for a board, `data` is the board's own `{ payload, signature }`; for a tag, its broadcast with its code. A gap is `{ id, device, from, to, readings, reason }`, the reason saying "not kept by the gateway".

The gateway it returns has `start()`, `heard(broadcast)` (what the Bluetooth scanner heard), `tick()` (the end of each minute: read the chiller, write the minute to the store, forward oldest first), `command({ id, device, value, expires_at })` (returns `{ status: "delivered" }` or `{ status: "refused", reason }`), `pending()` (what the store holds unconfirmed, each `{ id, device, at }`), `dropped()` (the drop record, each `{ device, from, to, readings }`), `fleet()` (one row for each device: `device`, `version`, `free_kb`, `restarts_7d`, `last_reading` `{ at, celsius? }`, `link`, `faults`, `note`) and `fleetPage()` (the fleet view as HTML with a `<table>`). The kit restarts the gateway by abandoning it and calling `createGateway` again on the same `dir`.

### The staged update (Task 5)

`gateway/src/rollout.ts` exports `createRollout({ image: { board, version }, devices, send, now })`, with `start(by)`, `report(id, { version, healthy, rolled_back, reason })`, `next(by)` (returns `{ ok, ... }`), `halt(by)` and `status()` (`{ state, ... }`, `state` `stopped` after a rollback or a halt). Only boards of the image's own kind are sent it.

### The cold-room board (Tasks 4, 5 and 6)

`cargo run -p cold-board --` with `--board DIR`, a folder standing in for the board's flash:

- `flash --image FILE --device NAME [--role test|production] [--trust FILE]`: the factory. The trust list is YAML from `scripts/sign.mjs trust`, public keys only.
- `install --image FILE [--sig FILE]`: an update over the air. Prints JSON `{ installed, version }` or `{ installed: false, reason }`, and exits 0 either way.
- `run --events FILE --log FILE [--from TIME]`: starts the board and runs it on events (`reading`, `door`, `command`, `link`, `restart`, `button`, `reset`). Its log is JSON lines, each with `at` and `kind`: `boot` (`version`), `reading` (`celsius`, `version`, `free_bytes`, `sent`), `health` (`passed`, `checks`, `reason`), `good`, `rollback` (`from`, `to`, `reason`), and the rules' `action`, `refused`, `fault` and `report`. A latch file that can't be read is the board's stop latch failing.
- `status`: JSON with `running`, `good`, `pending` and `slots` (`{ a, b }` once there are two).
- `budgets --events FILE --faults FILE --limits FILE --image FILE` (Task 6, behind `npm run budgets`): prints a JSON report last, `{ budgets: [{ name, limit, measured, how, within }], passed }`, for `lowest_free_memory` (KB), `firmware_size` (bytes), `slowest_rule` (ms) and `messages_per_day`, and exits non-zero when one is broken. The kit slows `pub fn step` in `device/rules/src/step.rs` in a copy and expects the run to fail.

`scripts/sign.mjs` exports `newKey(dir, id, use)`, `signImage(image, keyFile, id)` and `trustList(pubFiles)`; a signature file is `{ key_id, signature }`, Ed25519 over the image's exact bytes.

### The release notes (Task 6)

`RELEASE-1.3.2.md`: 45.5's checklist and notes, with "production-ready, not certified", nothing that says or implies certified, and a last "Not tested" line naming what was never tested.

### The twin's enrolment (Task 7)

`twin/src/enrolment.ts` exports `createEnrolment({ devices: [{ id, public_key, by }] })`, with `key(device)`, `revoked(publicKey)`, `history(device)` and `replace({ device, public_key, by, confirmed_by? })` (returns `{ ok, reason? }`; public keys are base64 SPKI). The kit skips Task 7 until the file exists; its stand-in twin then checks every board's signature against it.

## Tasks

### Task 0
Install, run `npm run kit45`, and explain the failures: which need the gateway, which only the firmware, and which both. Change nothing.

### Task 1
The gateway: the broker's files, the tags and their codes, the chiller's driver, one signed link, and enrolment, 06:00 to 06:10, from the learner's `NOTES.md`.

### Task 2
Store and forward through the outage, 14:00 to 14:40, a restart at 14:20 and a batch sent twice; no command kept.

### Task 3
A store with a size limit, what it keeps and drops as the learner decided, and the drop shown at the twin.

### Task 4
Two slots and a bootloader that installs only signed, newer images; a production board refuses the test key.

### Task 5
The health check, the rollback, and the staged update with 1.4.0 at 18:00.

### Task 6
The fleet view, the budgets with CI, and `RELEASE-1.3.2.md`.

### Task 7 (extension)
A replaced board: a new key, the old one revoked, and the name moved only after Kamran confirms.
