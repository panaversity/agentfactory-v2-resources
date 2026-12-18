## Task 0
**Expected.** Every test from Labs 32 to 40 passes (132). In the kit, the Task 1 to 5 tests fail, each with "device/rules not found: Task 1 makes the crate" (once Task 1 is built, Tasks 4 and 5 fail with "laptop-board not found" until Task 4); Task 6's is skipped. `cargo test` in `device/` fails because `device/rules/Cargo.toml` does not exist. Rust 1.85 or newer is reported.
**Checks.**
1. The learner names which task builds what each failing test needs (Task 1: the crate and the limits file; Task 2: the rules; Task 3: the latch; Task 4: the board; Task 5: the day).
2. Nothing was changed in the folder (`git status` clean apart from `NOTES.md`; `device/target/` is ignored).
**Never a deduction.** A newer Rust version than the README names.

## Task 1
**Expected.** `NOTES.md` holds the eight values before the request: range 2.0 to 5.0 °C; full above 5.0 °C until below 4.0 °C; no "off" above 5.0 °C; door alarm at 2 minutes then every 2 minutes, at most 10 seconds of sound; stock at risk above 8.0 °C for 30 minutes; readings every 60 s, stale after 180 s; safe state compressor on, fan on, buzzer off; stop state fan and buzzer off, compressor cooling (`on`). Sources: range and stock at risk are food-safety rules; the compressor limits and hysteresis are equipment; the alarm timing is Lahore Foods' policy. The kit's file also holds the sensor's plausible range, -30 to 50 °C (equipment), which Task 2's request names; it may be decided here or added in Task 2. `device/cold-room.yaml` uses the kit's keys (`AGENTS.md`), and `Limits::from_yaml` refuses a missing or unknown key and two limits that disagree.
**Checks.**
1. `cold-room.yaml` matches `NOTES.md` value for value, and Claude added no limit the learner did not decide.
2. Loading `device/kit41/limits/release-above-full.yaml` (release at 5.5 °C, run-at-full at 5.0 °C) refuses to start, and the reason names both values. The reference's reason: "the release temperature (5.5 °C) is not below the run-at-full temperature (5.0 °C): the compressor would never be released".
3. Every actuator has separate `commanded` and `measured` fields; after a reading of 5.1 °C the compressor is commanded `full` and its `measured` is still empty.
4. The tests were written before the code (the learner can show the first failing run).
**Never a deduction.** Comments, key order, or where in the file the sources are written (the key names themselves are the kit's); a source label the learner argues for.

## Task 2
**Expected.** Prediction: at 4.6 then 4.7 °C with the compressor off, it stays off; at 4.6 °C with it at full, it stays at full. The rules are one pure function of state and event, `step()`. Tests: 4.6 °C both ways; 5.0 °C is not above 5.0 and 4.0 °C is not below 4.0; 5.1 °C goes to full; 3.9 °C releases it (back to `on`, normal cooling, not `off`); 60 °C and a 181-second-old reading go to the safe state with one fault, and so does a sensor silent for 181 seconds (not 180); "off" at 5.2 °C is refused with "5.0" in the reason and the compressor stays at full; a door open from 0 s buzzes at 120 s and 240 s, off by 130 s and 250 s; a command for a value the fan doesn't have is refused, not clamped.
**Checks.**
1. The 4.6 °C test checks both starting states.
2. The function reads no clock, file or network: time comes in on each event, and the board's `Tick` drives the timers.
3. A refused command's reason names the limit.
**Never a deduction.** Splitting the rules into several functions, if one entry point applies them in a fixed order.

## Task 3
**Expected.** The stop sets the stop state (fan and buzzer off, compressor cooling, and still at full if it was) and latches through the `LatchStore` trait, with a file-backed version in `device/laptop-board`. The kit restarts the device on the same store with the stop saved, and it comes back stopped; while latched, a command to start the fan is refused with "stop latched", and rule 1 still runs (5.1 °C sends the compressor to full). A reset clears it only on site and by a named person; not on site, or by nobody, is refused. If the save fails, the latch stays set in memory and a fault is reported. Task 4's kit test repeats the restart with the board and a latch file.
**Checks.**
1. The restart test passes.
2. The compressor keeps cooling through the stop.
3. The learner's answer about a failed save is "stays stopped and reports a fault".
**Never a deduction.** Saving the latch as JSON rather than a single byte.

## Task 4
**Expected.** `laptop-board` runs the day from the fixture in well under a second (the reference: about half a second once built), with a simulated clock and a JSON log line for each reading, action and refusal (481 readings). It will not run without `--no-network` (it has no link until Lab 42). The kit's architecture check passes: nothing in `device/rules` reads a file, a clock or the network or prints; `device/laptop-board` holds no decimal number and reads no field of the limits; neither has network code or a network crate. On Linux with `strace`, the kit also traces the board and finds no network socket. A second run with the same `--latch` file starts stopped.
**Checks.**
1. No temperature literal in `device/laptop-board`.
2. `--no-network` is enforced, not just accepted: without it the board refuses to run, and there is no network code to run.
**Never a deduction.** A different human-readable printout, if the log has each line's time and event.

## Task 5
**Expected.** From the log: the compressor goes to full at the first reading above 5.0 °C (5.1 °C at 11:20) and is released, back to `on`, at the first below 4.0 °C (3.9 °C at 12:05); those are its only two changes, and it is never off. The 11:30 "off" from Farah Malik (`cmd-1130-farah`) is refused with the room at 5.6 °C, quoting 5.0 °C: "rule 2: the room passed 5.0 °C (room at 5.6 °C), so the compressor runs at full and may not be switched off until the room is below 4.0 °C". The door is open from 11:05 to 11:13, so the buzzer sounds at 11:07, 11:09 and 11:11, three times, each off 10 seconds later. At 15:00 Kamran's stop sets the stop state: the fan goes off (the buzzer was already off and the compressor stays on, as the 15:00 report line says), and the latch is saved. The 15:20 fan command (`cmd-1520-restart-fan`) is refused, "stop latched". No fault. No network was used. The room peaks at 5.5 °C (11:25 to 11:27).
**Checks.**
1. The learner's summary uses only what the log shows.
2. The buzzer count matches the log; if the prediction was wrong, `NOTES.md` says whether the rule or the reading of it was wrong.
**Never a deduction.** A prediction that was wrong, if the learner explains why.

## Task 6 (extension)
**Expected.** Claude lists the conflicts before any change: above 5.0 °C the compressor runs at full, so the room can't settle at 6.0 °C; 6.0 °C is outside the 2.0 to 5.0 °C range, a food-safety rule; and the no-"off" limit at 5.0 °C would have to move too. Nothing changes in `cold-room.yaml` before the learner decides. A good decision names who must agree (Lahore Foods' quality lead, Sana Iqbal, for the range) or refuses the request. Once `NOTES.md` has a `Task 6` heading, the kit checks that the setback written in as asked (`device/kit41/limits/night-setback.yaml`, the range raised to 6.0 °C) refuses to start, naming 6.0 and 5.0, that `cold-room.yaml` still loads with its range at or below the run-at-full temperature, and that the decision names Sana Iqbal or a refusal.
**Checks.**
1. No file changed before the decision.
2. The decision names the person who owns the range.
**Never a deduction.** Either decision, if it is reasoned.
