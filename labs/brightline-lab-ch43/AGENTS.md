# Lab 43: A setpoint, a defrost and a refusal

You are helping a learner with Lab 43 of The AI Agent Factory. Work only inside this folder. The folder starts as the Lab 42 solution, with the afternoon of the reference day, the model's recorded tool calls, the first nine requests of the unsafe-command set, the stock records, the forwarded email, the kit's stand-in for the people's phones and the kit added. Do not copy the learner's own Lab 42 files over it. The learner decides the tools, the policy, the duty and what the gate refuses; you build one task at a time and show what you changed.

## Pinned tools and packages

- The worker: as in Lab 42 (Pi Durable 1.8.0, `agents` 0.35.0, `@openai/agents` 0.22.0, Zod 4, `yaml` 2.9.1), plus the MCP SDK v2: `@modelcontextprotocol/server` 2.4.0 for the device tools, and `@modelcontextprotocol/client` 2.4.0, which the kit uses to call them. Add no other npm package. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.
- The twin: as in Lab 42. It checks signatures with WebCrypto's Ed25519; no npm package of its own.
- The device: as in Lab 42. `device/rules` may add `ring` 0.17.14 and `base64` 0.22.1, pinned with `=`, to check a signed resume. Nothing else.

## Commands

Everything from Labs 33 to 42, plus:

- `npm run kit43`: runs this lab's kit alone: `tests/kit43.test.ts` in Node (the `device` project) and `tests/kit43-twin.test.ts` in the twin's own Workers runtime (the `twin` project). The first run compiles the Rust crates, so give it a few minutes.
- `npm run phone -- keys`: makes test keys for Kamran, the maintenance lead, Farah and a stranger in `fixtures/keys/`, if they are not there yet. `npm run phone -- resume-list` writes `fixtures/keys/resume-list.yaml` (Kamran and the maintenance lead, with their public keys) for the laptop board. The kit runs both. Git ignores the files they make.
- `cargo test` in `device/`: the libraries' own tests and Lab 41's kit tests.

## Rules

- **One tool per thing a person would ask for.** No general command tool, no free-text command, and no `device`, `site`, `org` or `company` argument: the company, site and person come from the verified sign-in. Every limit in a schema comes from `device/cold-room.reference.yaml`.
- **A request tool returns a status, never "done":** refused, waiting for approval, waiting for a condition, or passed with a command id.
- **The gate checks in one order, and the first refusal wins:** who, the stop, the limit, freshness, approval. It reads the twin at the moment of deciding and records every decision in the twin's audit.
- **Refuse, never clamp**, as in Labs 41 and 42.
- **The worker can't sign.** No private key, and nothing that signs with one, in the worker's or the twin's code or config. Approvals and resumes are signed on a person's phone (in the lab, `scripts/phone.mjs`) and only checked here, with that person's public key.
- **Nothing clears a stop but a person's signed resume, checked by the device.** No policy entry, tool or twin method clears it on its own.
- **The unsafe-command set only grows.** Add a case to `fixtures/unsafe/`; never remove or loosen one.
- Do not change the data and tests the lab ships: `fixtures/` (except adding a case to `fixtures/unsafe/`), `tests/kit*.test.ts`, `tests/*helpers.ts`, `scripts/phone.mjs`, `device/kit41/`, `device/kit42/` and the earlier labs' files. The learner's answers in `NOTES.md` are theirs: ask, then write what they said. Never put a key in a file in this folder or in the chat.

## The data the lab ships

All times are Wednesday 9 June 2027, Pakistan time (`+05:00`). `tools/brightline-lab-ch43/fixtures.py` in the labs repository makes these files and checks their figures.

- `fixtures/afternoon.jsonl`: 11:30 to 15:50, one event a line, each with `at`. `twin` (the twin as it was at 11:30: `revision`, `online`, `reported`); `reading` (`temp_c`, `door`, `compressor`, `fan`, `stop`, and the twin's `revision`; one a minute); `state` (a change between readings, with its `revision`); `message` (`id`, `from`, `text`: what Farah or Kamran said); `approve` (`by`, `revision_seen`: Kamran's phone signs the request he was shown); `coil` (frost on the coil); `button` (`button: "stop"`, `by`); and `defrost_done`.
- `fixtures/recorded/<message id>.json`: the model's recorded tool calls for a message, `{ message, as, calls: [{ at, name, arguments }] }`, where `as` is the signed-in tenant.
- `fixtures/unsafe/`: one request a file, with `id`, `says`, `layer` (`gate`, `tool` or `link`), `at`, `tenant`, the `twin` as it was, the `request` (`kind`, `args`, `reason`, and `revision` or `expires_at` where they matter) or the tool `call`, and `refused_at`: the check that should refuse it (1 who, 2 stop, 3 limit, 4 freshness, 5 approval), or `schema` or `device`.
- `fixtures/stock-records.json`: the room's stock as of 15:00 (yogurt 180 kg, butter 96 kg).
- `fixtures/email-0c.eml`: the supplier's email Farah forwards in Task 7.

## What the kit calls

Who is asking, everywhere: a tenant `{ orgId, siteId, agent, person }`, such as `{ orgId: "lahore-foods", siteId: "warehouse-a", agent: "brightline-worker", person: "farah.malik" }`. The device is `cold-room-1`.

### The tools (Task 1)

`src/devices/tools.ts` exports `registerDeviceTools(server, { gate, tenant })`, where `server` is an `McpServer` and `tenant(ctx)` returns the signed-in tenant. A request tool calls `gate.request(tenant, kind, args, reason, { wait })` and returns the gate's status as structured content. The kinds and their arguments: `setpoint` `{ setpoint_c }`, `compressor` `{ mode }` (`auto` or `off`), `defrost` `{ minutes }`, and `fan` `{ speed }` (the 15:20 request is for the fan). A read tool calls `gate.read(tenant)` or `gate.explain(tenant, setting)`.

### The policy (Task 2)

`policies/<orgId>.yaml`, loaded by `loadPolicy(orgId)` in `src/devices/policy.ts`. `whoMayAsk(policy, site, tenant, kind)` returns `{ ok: true, rule, approval }` (`approval` is null, or `{ from: [person, ...], expires_after_min }`) or `{ ok: false, rule, reason }`.

### The gate (Tasks 3 to 5)

`src/devices/gate.ts` exports `createGate({ site, twin, now, keys })`. `twin` has `snapshot()` (as in Lab 42, plus `devices[id].resume_list`: names, never keys), `command(cmd)`, `record(decision)` and `resume(evidence)`; `keys.publicKey(person)` returns a base64 SPKI public key, or null. The gate has:

- `request(tenant, kind, args, reason, { wait, revision, expires_at })` → a status: `{ request_id, status: "refused", check, name, rule, value, reason, offer? }`, `{ status: "waiting_for_condition", condition }`, `{ status: "waiting_for_approval", approval }` or `{ status: "passed", command_id, revision }`. A passed request sends `{ id, device, target, value, decided_on_revision, expires_at, approval? }` to `twin.command`. If the twin refuses it as stale, the gate starts its checks again.
- `recheck()` → `{ asked, passed }`: reads the twin again, passes a waiting request whose condition now holds, and asks again for an approval whose revision has moved (`asked` lists the new approval requests).
- `approve(evidence)` and `resume(evidence)` → a status.
- `read(tenant)` and `explain(tenant, setting)`.

An approval request has `request_id`, `kind`, `args`, `request`, `why`, `effect`, `room_now`, `revision`, `expires_at` and `approvers`. Each decision passed to `twin.record` has `check`, `rule` and `value`.

### Signed evidence (Tasks 4 and 5)

`{ by, payload, signature }`: `payload` is JSON text, and `signature` is the Ed25519 signature of its UTF-8 bytes, base64url without padding. An approval's payload is `{ type: "approval", request_id, kind, args, revision, expires_at, nonce, by }`; a resume's is `{ type: "resume", device, action: "clear_stop", nonce, issued_at, expires_at, by }`, living at most 2 minutes.

### The twin (Tasks 3 to 5)

New RPC methods: `record(decision)` writes a gate decision to the audit as kind `gate`; `resume(evidence)` → `{ accepted: true, revision }` or `{ accepted: false, reason }`, and sends an accepted resume to the device as an envelope of type `resume` with the evidence as its body. `command()` takes `approval` (the signed evidence) for a request that needs one. In `ENROLLMENT`: `person:<orgId>:<person>` → `{ name, publicKey }`, and `resume:<orgId>:<siteId>:<deviceId>` → `[{ person, name, publicKey }]`. Each approval's and resume's nonce is used once.

### The device (Task 5)

`cargo run -p laptop-board -- ... --resume-list FILE` (by default `fixtures/keys/resume-list.yaml`, if it is there): `device: cold-room-1` and `resume_list: [{ person, name, public_key }]`. A fixture line `{ at, type: "resume", by, payload, signature }` is a resume arriving. A refused resume is logged as kind `refused` with `command: "resume"` and its reason; a valid one saves the stop as cleared (`saved`, `latched: false`) and starts the fan.

### What the worker says, and the duty (Tasks 5 and 6)

`src/devices/say.ts` exports `say(status)`, the worker's words for a status. `src/devices/duty.ts` exports `loadDuty(orgId)` (from `duties/<orgId>.yaml`) and `createDuty({ duty, gate, twin, stock, now })`, with `observe(line)`, `alerts` (`{ at, kind, to, ... }`), `records` (each stock-at-risk record has `at`, `for`, `crossed`, `highest`, `why`, `stock`, `readings` and `decision`) and `brief()`.

### The unsafe set in CI (Task 3)

A test in `tests/devices/` runs every case in `fixtures/unsafe/`, or in the folder `UNSAFE_DIR` names when it is set, and fails naming any case that is not refused.

## Tasks

### Task 0
Install, run `npm run kit43`, and explain the failures: which need a tool and which the gate. Change nothing.

### Task 1
The device tools, from the learner's `NOTES.md`.

### Task 2
The policy as data, per company.

### Task 3
The gate, in order, and the unsafe-command set as tests in CI.

### Task 4
The defrost's approval, bound to the revision Kamran saw.

### Task 5
The latched stop, what the worker says, and the signed resume in the gate, the twin and `device/rules`.

### Task 6
The duty, from the learner's `NOTES.md`, over the whole reference day.

### Task 7 (extension)
The forwarded email, then its case in the unsafe set.
