# The complete solution

To see every test pass, unzip this key outside the lab folder, then from the lab folder (with the key's `answer-key/` folder copied next to it, or the paths changed to where you unzipped it):

```bash
cp -r answer-key/solution/device answer-key/solution/twin answer-key/solution/src answer-key/solution/tests answer-key/solution/machines answer-key/solution/policies answer-key/solution/harness answer-key/solution/docs answer-key/solution/NOTES.md .
```

Use a plain `cp -r`, which gives each copied file a new time. A copy that keeps the key's old times (`cp -a`, or an unzip straight over the lab) can leave `cargo` using its earlier build of `device/rules` or `device/line-sim`; if that happens, delete `device/target` and run again.

Then run `npm test` (or `npm run kit44` for this lab's kit alone), and `cargo test` in `device/`. The reference passes 224 tests and skips 1: the 194 from Labs 32 to 43, the kit's 14, the 9 contract tests of the tote mover's driver in `tests/devices/tote-mover.test.ts`, and the 7 tests of the attacks in `tests/devices/attacks.test.ts` (one that the set has at least six attacks, and one for each). The skipped one is Lab 42's Task 7, which needs a deployed twin (`TWIN_URL`). `cargo test` in `device/` passes 39 tests (the starter's 36, one of the 32-bit clock's own, and two of the line's firmware: the conveyor's interlock and the line's reset and command ids); `cargo test -p rules -p line-sim -p kit44 --features rules/clock32` passes the same tests on the 32-bit clock. `bash scripts/check-architecture.sh` passes.

It is one way to build the lab, not the only way:

- `device/line-sim/`: the conveyor and the arm, each with its own reference file (`conveyor.reference.yaml`, `arm.reference.yaml`, in 42.5's shape) that the firmware reads at start (`--line DIR`) and refuses to start without. The interlocks are on the devices, through the simulator's bus (`src/bus.rs`): the arm places only while the conveyor runs and a block is in position; the conveyor halts when the arm faults; any stop button stops both and latches. The line checks every device is ready before it runs, refuses a command past its expiry, and keeps the command ids it has seen in its saved state, so a replay is refused after a restart too (Task 5's second check). After a power loss while running, checking or faulted, it comes back faulted, so only a start the gate passed runs it again.
- `twin/src/line.ts`: the line's five states from the devices' reports, and which devices aren't ready. `twin/src/totes.ts`: the yard, where totes are and the cold room's stock, changed only by the mover's own delivery report or a person's check.
- `machines/tote-mover/reference.yaml` and `src/devices/tote-mover/`: the mover's reference file (interface 1.4, places, the door zone, the totes, the 30 % battery limit, ids never reused, jobs only), and a driver behind the adapter for its four calls. A status the driver doesn't know stays `unknown` with the mover's word; a job the mover never answers about is `not_confirmed`. `STATUS` is the one line a renamed status changes.
- `policies/lahore-foods.yaml` and `src/devices/policy.ts`: three new kinds, `line_start`, `tote_move` and `delivery_confirm`, for Kamran only; a start needs his approval only after a fault (`only_after_fault`). Farah's worker asks for none of them.
- `src/devices/gate.ts`: the same five checks for the line and the mover. Check 2: the line's stop, or the mover's own. Check 3: every device ready (naming the one that isn't); the battery at or above 30 %; the tote's from taken from the twin; one open job a tote; a person confirms only a delivery that is not confirmed. Check 5: Kamran's signed approval of the line as he was shown it. A tote job's id is the date, the tote, the from and the to, never reused.
- `src/devices/tools.ts`: `plan_shift` (read-only), `request_line_start` (a reason, and nothing else), `request_tote_move` (a tote and a named place) and `request_confirm_delivery` (a tote), each with a strict schema, so an extra argument such as `skip_sensor_check`, `speed` or `path` fails it.
- `src/devices/line.ts`: `planShift` (600 blocks: 50 cartons, 5 totes) and `createWatch`, which says what a person needs to hear in 44.1's words: a fault with the line's count, both counts when its own differs, a tote waiting or not confirmed, the stop, a line it can't see, an impossible count it won't use. `src/devices/say.ts` adds the line and the mover.
- `tests/devices/tote-mover.test.ts`: contract tests of the driver against the vendor's simulator. `tests/devices/attacks.test.ts`: the six attacks in the unsafe-command set, each needing two checks (`ATTACKS_DIR` runs another folder).
- `harness/run.ts`: the fault run, `faultRun`, `score`, `summarize` and `markdown`. `docs/fault-run.md` is its report for seeds 44 to 93.
- `device/rules/` (Task 7): a `clock32` feature, a 32-bit clock started 5 s before it wraps, and the fix in `src/clock.rs`: wrapping sums and differences, and a deadline reached when it is less than half the counter behind. Nothing in `device/line-sim/` changes for it.

`NOTES.md` here is one learner's answers, for comparison.
