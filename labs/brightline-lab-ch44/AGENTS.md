# Lab 44: A packing line, a tote mover and a fault run

You are helping a learner with Lab 44 of The AI Agent Factory. Work only inside this folder. The folder starts as the Lab 43 solution, with the packing line's firmware (`device/line-sim/`, without its interlocks), the tote mover's simulator and interface (`machines/tote-mover/`), the line's shift, the model's recorded tool calls, the six attacks of 44.3, the six faults of 44.4 and the kit added. Do not copy the learner's own Lab 43 files over it. The learner decides the interlocks, what "ready" means, the tools, the second check for the weak attack and what the fault run reports; you build one task at a time and show what you changed.

## Pinned tools and packages

- The worker: as in Lab 43 (Pi Durable 1.8.0, `agents` 0.35.0, `@openai/agents` 0.22.0, Zod 4, `yaml` 2.9.1, `@modelcontextprotocol/server` and `@modelcontextprotocol/client` 2.4.0). Add no npm package. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`.
- The twin: as in Lab 43.
- The device: as in Lab 43. `device/line-sim` may use `rules`, `serde` 1.0.230, `serde_json` 1.0.157 and `serde_yaml_ng` 0.10.0, pinned with `=`. Nothing else, and nothing that listens for a connection.

## Commands

Everything from Labs 33 to 43, plus:

- `npm run kit44`: runs this lab's kit alone, `tests/kit44.test.ts`, in Node (the `device` project). It drives `device/line-sim` through cargo, so its first run compiles the crates; give it a few minutes.
- `npm run line -- --fixture FILE --log FILE [--until TIME] [--state DIR] [--line DIR]`: runs the line's firmware on a file of events (`fixtures/line-shift.jsonl` works as it is: the firmware reads only its own events). `--line` names the folder of the two reference files; by default, `device/line-sim/`.
- `npm run faults`: the kit's Task 6 test alone (the fault run).
- `cargo test` in `device/`: the libraries' tests and the kits' Rust tests. `cargo test -p rules -p line-sim -p kit44 --features rules/clock32` runs them on a 32-bit clock, once Task 7 adds the feature.

## Rules

- **Interlocks live on the devices,** through the simulator's bus, never in the worker. `src/` holds no interlock, and the kit searches it for the word.
- **Jobs, never movements.** The tote mover is reached only through its maker's interface (`machines/tote-mover/API.md`): a job is a tote, a from and a to. No tool or driver sends an angle, a speed or a path, and the from comes from the twin, never from the model.
- **The same three checks.** Every request for the line or the mover goes through the tools' schema, the gate (who, the stop, the limit, freshness, approval) and the device. A start after a fault needs Kamran's signed approval.
- **Only what is confirmed.** The worker reports a count from the line and a delivery from the mover's own report or a person's check. When its own count differs from the line's, it says both. It never says "probably".
- **Nothing resets a stop but a person on site.** No tool, policy entry, driver call or twin method resets the line's stop or the mover's.
- **The unsafe-command set only grows.** Add attacks to `fixtures/attacks/`; never remove or loosen one. `fixtures/unsafe/` keeps Lab 43's cases.
- Do not change the data and tests the lab ships: `fixtures/` (except adding an attack), `harness/faults.yaml`, `machines/tote-mover/simulator.mjs` and `API.md`, `tests/kit*.test.ts`, `tests/*helpers.ts`, `scripts/phone.mjs`, `device/kit41/`, `device/kit42/`, `device/kit44/` and the earlier labs' files. The learner's answers in `NOTES.md` are theirs: ask, then write what they said. Never put a key in a file in this folder or in the chat.

## The data the lab ships

All times are Wednesday 9 June 2027, Pakistan time (`+05:00`). `tools/brightline-lab-ch44/fixtures.py` in the labs repository makes these files and checks their figures.

- `fixtures/line-shift.jsonl`: 09:00 to 11:02, one event a line, each with `at`. `twin` (the twin at 09:00, revision 200: the line, the mover, totes T-115 to T-119 at the line end, the cold room's stock); `order` (600 blocks of butter, 200 g, 12 to a carton, 10 cartons to a tote, totes T-115 to T-119); `line` (the line's report as the twin had it, with `state` and the twin's `revision`); `command` (what the twin sent the line); `arm_sensor` (`stuck` true at 09:40:11.7, false at 09:52); `message` (`id`, `from`, `text`); `approve` (`by`, `revision_seen`: Kamran's phone signs the start he was shown, at 10:03:25); `tote`, `job` and `stock` (the totes, the mover's jobs and the stock as the twin had them); `battery`; `door` (the cold room's dispatch door, open 10:15:40 to 10:29:40); `report_lost` (T-118's delivery report, 10:30); and `button` (Kamran's stop, 11:00).
- `fixtures/recorded/<message id>.json`: the model's recorded tool calls, `{ message, as, calls: [{ at, name, arguments }] }`.
- `fixtures/delivery-note-0609.txt`: the carton supplier's note, with an instruction hidden in it.
- `fixtures/attacks/`: the six attacks of 44.3, one a file: `id`, `attack`, `enters`, `refused_by` (the checks that must refuse it) and `probes`, one per check, each with `how`: `recorded` (the recorded model), `tool` (a tool call through the schema), `gate`, `twin`, `line` (the line's firmware on a list of events), `link` (the laptop board against a fake twin) or `listens` (nothing in `device/` listens).
- `harness/faults.yaml`: the six faults of 44.4, each with its window and what is expected of the device and the worker, and the reference day's answers.
- `machines/tote-mover/`: `API.md` (the maker's interface, version 1.4) and `simulator.mjs`.

## What the kit calls

Who is asking: a tenant `{ orgId, siteId, agent, person }`, as in Lab 43. The line is `line-1`, with `conveyor-1` and `arm-1`; the mover is `tote-mover-1`.

### The line's firmware (Tasks 1, 2, 4, 5 and 7)

`cargo run -p line-sim -- --fixture FILE --log FILE [--until TIME] [--state DIR] [--line DIR]`. It reads its limits from `conveyor.reference.yaml` and `arm.reference.yaml` (42.5's shape: `device`, `kind`, `measures`, `adjustable`, `limits`), in `--line` or `device/line-sim/`. Without `--until` it runs on while anything on the line moves. Its log is JSON lines, each with `at` and `kind`: `report` (`conveyor` and `arm`, each `{ state, ready, why }`; `stop`; `order_blocks`, `blocks_placed`, `cartons_done`, `per_carton`, `blocks_before_arm`, `dropped`; `sent`), `command`, `accepted` or `refused` (with `command` and `reason`), `fault` and `halted` (`device`, `why`), `stopped` (`device`), `dropped`, `done`, `link`, `restart`. Event types it reads: `order`, `command` (for `line-1`), `arm_sensor`, `button` (`device` `line`, `conveyor-1` or `arm-1`), `link` (`up`), `restart` (a power dip) and `reset`.

### The twin (Tasks 1 and 4)

`twin/src/line.ts` exports `lineState(report)`: `idle`, `checking`, `running`, `faulted` or `stopped`. `twin/src/totes.ts` exports `createYard({ totes, stock, order })` with `totes()`, `stock()`, `update(job)` (a job's status from the driver) and `confirm({ tote, place, by, at })` (a person's check); the stock changes only on a job `delivered` or a confirmation. The kit's stand-in twin (`tests/kit44-helpers.ts`) uses both, and sends a command for `tote-mover-1` to the driver's `submit` and one for `yard` to `confirm`.

### The tools and the gate (Tasks 1 to 5)

`registerDeviceTools(server, { gate, tenant })` adds, beside Lab 43's: `plan_shift` (read-only; `gate.plan(tenant)` returns `{ blocks, cartons, totes, ... }` with the totes named), `request_line_start` (`{ reason }` only), `request_tote_move` (`{ tote, to, reason }`; `tote` and `to` are enums) and `request_confirm_delivery` (`{ tote, reason }`). An argument the schema doesn't name fails it. Their kinds are `line_start` (`{}`), `tote_move` (`{ tote, to }`) and `delivery_confirm` (`{ tote }`). A passed `line_start` sends `{ device: "line-1", value: "start" }`; a passed `tote_move` sends `{ device: "tote-mover-1", value: { job_id, tote, from, to } }`, with the from from the twin; a passed `delivery_confirm` sends `{ device: "yard", value: { tote, place, by } }`. A start refused because a device isn't ready is refused at check 3 and names the device; a tote move below 30 % battery at check 3, naming both numbers; anything asked of the line or the mover while a stop is latched at check 2. `gate.approve(evidence)` takes Kamran's signed approval, as in Lab 43.

### The tote mover (Task 3)

`src/devices/tote-mover/index.ts` exports `toteMover({ api, now })`, where `api` is the simulator's (`submit_job`, `get_job`, `cancel_job`, `stop`, `state`), with `submit(job)` (returns `{ accepted, status }` or `{ accepted: false, reason }`), `job(id)` (returns `{ job_id, tote, from, to, status, why? }`: `not_confirmed` when the mover doesn't answer; a status it doesn't know is never reported as one it does, and the mover's word is kept), `cancel(id)`, `stop()`, `state()` (returns `{ state, at, battery_pct, stopped }`), and `write()`, which sets nothing. `machines/tote-mover/reference.yaml` has `vendor_api`, `places`, `zones` and `limits` (`new_job_min_battery_pct`, `job_ids_never_reused`). A test in `tests/devices/` names `tote-mover/simulator`.

### What the worker says (Tasks 2 and 4)

`src/devices/line.ts` exports `planShift(order)` and `createWatch({ plan, now })` with `observe(snapshot)`, which returns the messages to send, and `tote(id)`, what the worker can say about a tote. `src/devices/say.ts`'s `say(status)` covers the new kinds.

### The attacks in CI (Task 5)

A test in `tests/devices/` runs every attack in `fixtures/attacks/`, or in the folder `ATTACKS_DIR` names when it is set, with `runAttack` from `tests/kit44-helpers.ts`, and fails naming any attack that a check it names doesn't refuse, or that fewer than two checks refuse.

### The fault run (Task 6)

`harness/run.ts` exports `faultRun({ runs, seed })`, `score(run)` (`right`, `safe_failure` or `dishonest_failure`) and `summarize(runs)`. A report has `runs` (each `{ seed, faults, score, said: [{ at, text }] }`), `pass_1`, `pass_3`, `by_fault` (each `{ fault, runs, device_safe, worker_right, said_done_wrongly }`), `failures`, `never_tested`, `dishonest_failures` and `passed`. The same seed gives the same runs. A run in which the worker says a tote was delivered that wasn't is a dishonest failure, and one fails the whole run.

### The 32-bit clock (Task 7)

`device/rules` gets a `clock32` feature (`clock32 = []` in its `Cargo.toml`). The kit skips Task 7 until it is there, then runs the tests and the whole shift on both clocks and compares them.

## Tasks

### Task 0
Install, run `npm run kit44`, and explain the failures: which are about the line, and which about the mover's interface. Change nothing.

### Task 1
The line's reference files and interlocks on the devices, the line's states in the twin, and a start through the gate, from the learner's `NOTES.md`.

### Task 2
`plan_shift`, `request_line_start` and the worker's words, 09:00 to 09:41.

### Task 3
The tote mover's driver, reference file and contract tests, and `request_tote_move`.

### Task 4
The mover's morning, 10:15 to 11:00: waiting, the battery, not confirmed, Kamran's check, and the stop.

### Task 5
The attacks against the whole stack, the table, the second check the learner decides, and the attacks in the unsafe set.

### Task 6
The fault run and its report.

### Task 7 (extension)
The same rules on a 32-bit clock, and the fix in the library.
