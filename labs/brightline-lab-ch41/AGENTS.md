# Lab 41: Keep the cold room in range with the link cut

You are helping a learner with Lab 41 of The AI Agent Factory. Work only inside this folder. The folder starts as the Lab 40 solution, with a `device/` Rust workspace added for the cold room. Do not copy the learner's own Lab 40 files over it. The learner decides the limits and the rules; you build one task at a time and show what you changed.

## Pinned tools and packages

- The worker: as in Lab 40 (Pi Durable 1.8.0, `agents` 0.35.0, `@openai/agents` 0.22.0, Zod 4). Add no npm package. If `npm install` fails with "edgesOut", use `--legacy-peer-deps`. Nothing in this lab changes the worker.
- The device: stable Rust 1.85 or newer, installed with `rustup`. No chip toolchain, no board, no ESP tools. Crates, pinned with `=`: `serde` 1.0.230 (with `derive`) and `serde_yaml_ng` 0.10.0 in `device/rules`; `serde_json` 1.0.157 in `device/laptop-board`. Add no other crate, and never a network or async crate.

## Commands

Everything from Labs 33 to 40, plus:

- `npm run kit41`: runs `tests/kit41.test.ts` alone. It runs in Node, not in the Worker (the `device` project in `vitest.config.ts`), and drives `cargo` in `device/`. The first run compiles the crates, so give it a minute. `npm test` runs it too, after the worker's tests.
- `cargo test` in `device/`: the library's own tests and the kit's Rust tests (`device/kit41/tests/`). One task's kit tests: `cargo test -p kit41 --test task1` (`task2`, `task3`, `task6`).
- `npm run board`: runs the laptop board on the reference day with `--no-network`, and prints the log.

## Rules

- **Every limit is written once**, in `device/cold-room.yaml`, and only the learner's numbers go in it. Add no limit they did not decide.
- **The rules are a hardware-free library**: `device/rules` reads no file, no clock and no network, and prints nothing. It takes the limits file's text and one event at a time, each with its own time.
- **The board decides nothing**: `device/laptop-board` feeds events in and carries actions out. It holds no temperature or other threshold, and reads no field of the limits (it passes them to the rules whole).
- **`--no-network` means exactly that.** Nothing in `device/` opens a connection; the board refuses to run without the flag, because it has no link until Lab 42.
- **Refuse, never clamp.** A command that would pass a limit is refused with the limit in the reason; nothing is changed to the nearest allowed value.
- **Commanded and measured are two fields** on every actuator. A command is not done until it is measured.
- **A stop stays stopped.** It is latched through the storage trait; if the save fails, it stays set in memory and a fault is reported. Only a reset on site by a named person clears it. No command does.
- Do not change the data and tests the lab ships: `fixtures/`, `tests/kit*.test.ts`, `tests/*helpers.ts`, `device/kit41/`, and the earlier labs' files. The learner's answers in `NOTES.md` are theirs: ask, then write what they said.

## The data the lab ships

`fixtures/reference-day.jsonl`: the cold room's events on Wednesday 9 June 2027, 07:30 to 15:30 Pakistan time, one a line, in delivery order. Each has `at` (`2027-06-09T07:30:00+05:00`) and `type`: `reading` (`celsius`, one a minute, 481 in all), `door` (`open`), `command` (`id`, `actuator`, `value`, `from`, `note`) and `button` (`button: "stop"`, `by`). The two commands stand in for what would reach the device if the gate and the twin let them through: the worker isn't connected yet (Chapter 42). The router outage at 14:00 is not in the file: with `--no-network` from the start, the device never had a link to lose. `tools/brightline-lab-ch41/fixtures.py` in the labs repository makes the file and checks its figures.

`device/kit41/`: the kit's Rust tests, which use `device/rules` as a path dependency, and three limits files in `device/kit41/limits/` that must refuse to start: the release temperature at 5.5 °C, above the 5.0 °C run-at-full; the stale-reading time missing; and (Task 6) the range raised to 6.0 °C.

## What the kit expects

### `device/cold-room.yaml` (Task 1)

These keys, every one required; temperatures in °C, times in seconds; settings `"on"`, `"off"` or `"full"` (quote them). Comments may say where each limit comes from.

```yaml
target_range: { min_c, max_c }
compressor: { full_above_c, release_below_c, no_off_above_c }
door_alarm: { after_s, every_s, buzzer_max_s }
stock_at_risk: { above_c, for_s }
readings: { every_s, stale_after_s, plausible_min_c, plausible_max_c }
safe_state: { compressor, fan, buzzer }
stop_state: { compressor, fan, buzzer }
```

### `device/rules` (Tasks 1 to 3)

- `Limits::from_yaml(text: &str) -> Result<Limits, String>`, with public fields named as the keys above (`limits.compressor.full_above_c`). It refuses, naming the values, a missing or unknown key and two limits that disagree: at least the release temperature not below the run-at-full temperature, and the range's high end above the run-at-full temperature. `Limits` is `Clone`.
- `Setting { Off, On, Full }` (only the compressor has `Full`), `Part { Compressor, Fan, Buzzer }`, and `Output { commanded: Setting, measured: Option<Setting> }`.
- `State` with public `compressor`, `fan` and `buzzer` (`Output`), `latched: bool` and `fault: Option<String>`, and `State::start(&limits, latched, at)`.
- `Event`: `Reading { at, taken_at, celsius }`, `Door { at, open }`, `Tick { at }`, `StopButton { at }`, `Reset { at, on_site, by }`, `Command { at, id, part, value }`, `Measured { at, part, value }`. Times are `u32` seconds on the device's clock.
- `Action`: `Set { part, value, reason }` (only when the commanded value changes), `Refuse { id, reason }`, `Fault { reason }` (once, when a fault starts), `Report { text }`, `SaveLatch { latched }`.
- `step(&limits, &state, &event) -> (State, Vec<Action>)`: the five rules. The door alarm and a silent sensor are timers, checked on every event, so the board's `Tick` drives them.
- `LatchStore { fn load(&mut self) -> Result<bool, String>; fn save(&mut self, latched: bool) -> Result<(), String>; }` and `Device<S: LatchStore>` with a public `state`, `Device::start(limits, store, at) -> (Device<S>, Vec<Action>)`, `handle(&mut self, &event) -> Vec<Action>` (carries out `SaveLatch` through the store) and `into_store(self) -> S`.

### `device/laptop-board` (Tasks 3 and 4)

A workspace member (add it to `members` in `device/Cargo.toml`), run as `cargo run -p laptop-board -- --no-network [--fixture FILE] [--limits FILE] [--latch FILE] [--log FILE]`. The defaults are the lab's `fixtures/reference-day.jsonl` and `device/cold-room.yaml`, and the log `.lab/day.log.jsonl`. Without `--latch`, each run is a new device; with it, a second run is a restart that keeps the stop. The file-backed `LatchStore` lives here (Task 3 may start the crate with it).

The simulated clock: each second from the first event to the last, feed that second's events in file order, then one `Tick`. After the board carries out a `Set`, feed back `Measured` with the same value: the simulated actuator does what it is told.

The log is JSON Lines, one object a line, each with `at` (`HH:MM:SS`) and `kind`: the first line `start` (`latched`); then `reading` (`celsius`), `door`, `button`, `command` and `reset` for what came in, and `action` (`actuator`, `value`, `reason`), `measured`, `refused` (`command`, the command's id, and `reason`), `fault` (`reason`), `report` (`text`) and `saved` (`latched`) for what the device did. No line for a tick.

## Tasks

### Task 0
Check Rust, install, run `npm run kit41`, explain the failures. Change nothing.

### Task 1
`device/cold-room.yaml` from the learner's `NOTES.md`, then `device/rules` with the loader, tests first.

### Task 2
The five rules (rule 5 waits for Task 3) as `step()`. Test 4.6 °C from both starting states.

### Task 3
Rule 5, `LatchStore`, `Device`, and the file-backed store. Test a restart in the middle of a stop, and a failed save.

### Task 4
`device/laptop-board`, as above. Search it for a temperature: there must be none.

### Task 5
Run the day with `--no-network` and report from the log only.

### Task 6 (extension)
List the limits a night setback to 6.0 °C would touch. Change no file until the learner decides; they record the decision in `NOTES.md` under a `Task 6` heading, which turns on the kit's Task 6 test.
