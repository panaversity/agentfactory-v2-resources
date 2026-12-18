# Lab 41: Keep the cold room in range with the link cut

Chapter 41 of *The AI Agent Factory*, Second Edition. This file is the book's page for this lab, [Lab 41: Keep the cold room in range with the link cut](https://agentfactory.panaversity.org/physical-ai-workers/the-reflex-architecture/lab/), so you can do the lab without the book.

**What you do.** Lahore Foods wants Brightline's worker to look after its cold room. Before the worker may touch it, the cold room must be able to look after itself. You start from the worker as Lab 40 left it, and give it its first device: a simulated cold room on a **laptop board**, a small Rust program that behaves like the cold room's controller. You decide its limits and rules, Claude Code writes them as a hardware-free library with tests, and you run the first hours of the reference day with the network cut from the start.

**Core path.** Tasks 0 to 5. **Extension.** Task 6.

**What you need.** The lab's starting point, not your own Lab 40 folder. The setup from [32.8](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/choosing-the-foundation/set-up-once-with-claude-code/), plus Rust, installed with `rustup` (Task 0 checks it). No board, no chip toolchain, no API key and no Cloudflare account: everything in this lab runs on your laptop.

**Time.** About 4 to 5 hours for the core path, in two sittings. Task 2 is the longest, at about an hour and a half. The extension takes about 40 minutes.

**Download.** `brightline-lab-ch41.zip`, from the labs repository's releases, like every lab before it. It starts as the Lab 40 solution and adds a `device/` folder with an empty Rust workspace, `fixtures/reference-day.jsonl` (the day's sensor events from 07:30 to 15:30, one a line), and `tests/kit41.test.ts` with `device/kit41/`, which fail until you build each part.

> [!NOTE]
> **This lab is written but not built yet.** The download, its reference solution and the answer keys come with the lab's build, and its learner runs come after that. Until then, read it as the design.

**How a task works.** Each task gives you a request to send to Claude Code, then **What good looks like**, then **Check before you approve**. Some tasks ask you to **decide first** or **predict first**: write your answer in `NOTES.md` before you send the request. The decisions are yours. Claude may challenge them, but it doesn't make them.

**Where the lab is simpler than the chapter.** The laptop board has no real chip: its sensors are read from the fixture file, and its clock runs as fast as the test wants, so a day takes seconds. The stop is saved to a file, standing in for the chip's memory. The worker is not connected to the device yet; Chapter 42 does that. And the C driver of 41.5 stays in the bootcamp, which builds it in its step 2.

### Sitting 1: the limits and the rules

#### Task 0. Start clean

Unzip the download and open its folder in Claude Code.

> Task 0. Read CLAUDE.md and the README. Check that Rust is installed and say which version. Install the pinned packages. Run npm run kit41 and tell me what fails and why. Change nothing else.

**What good looks like:** every test from Labs 32 to 40 passes. In the kit, the tests for Tasks 1 to 5 fail, because the device does not exist yet, and Task 6's are skipped.

**Check before you approve.** Read the failures. Which task builds what each one is missing?

#### Task 1. The cold room's limits

**Decide first.** Write in `NOTES.md`, from the table in "What you will build": the target range, when the compressor runs at full and when it is released, the one limit no command may pass, the door alarm, the stock-at-risk rule, the stale-reading time, the safe state on a fault, and the stop state. For each, say whether it comes from Lahore Foods' policy, the equipment or a food-safety rule.

> Task 1. From 41.2 and my NOTES.md: write device/cold-room.yaml with the cold room's limits, safe state and stop state, exactly as I decided them. Then make a Rust crate, device/rules, with no hardware and no network in it, that loads the file and refuses to start if any limit is missing or two limits disagree (for example, a release temperature above the run-at-full temperature). Keep every actuator's commanded value and measured value as two separate fields. Write tests first.

**What good looks like:** `cargo test` in `device/rules` passes. The kit's Task 1 tests pass, including the one that loads a file where the release temperature is 5.5 °C, above the 5.0 °C at which the compressor runs at full, and expects a refusal to start.

**Check before you approve.** Open `cold-room.yaml` beside `NOTES.md`. Is every number yours? If Claude added a limit you didn't decide, take it out or decide it now.

#### Task 2. The rules, with hysteresis

**Predict first.** The room is at 4.6 °C and the compressor is off. The next reading is 4.7 °C. What does the compressor do? Then the room is at 4.6 °C and the compressor is at full. What does it do?

> Task 2. From 41.4: write the five rules as one function in device/rules that takes the current state and one new event (a reading, a door change, a button, a command) and returns the new state and any actions, with no clock or I/O of its own. Rule 1: above 5.0 °C, compressor at full until below 4.0 °C. Rule 2: above 5.0 °C, refuse any command to switch the compressor off, with the limit in the reason. Rule 3: door open 2 minutes, buzzer at most 10 seconds, again every 2 minutes. Rule 4: a reading older than 180 seconds, or outside -30 to 50 °C, goes to the safe state and reports a fault. Rule 5 waits for Task 3. Never clamp a command to the nearest allowed value: refuse it. Test every rule, and test the case between 4.0 and 5.0 °C both ways.

**What good looks like:** the kit's Task 2 tests pass: 4.6 °C keeps the compressor as it was, both ways; 5.1 °C runs it at full; 3.9 °C releases it; a reading of 60 °C goes to the safe state; a command to switch off at 5.2 °C is refused with "5.0" in the reason.

**Check before you approve.** Find the test for 4.6 °C. Does it check both starting states? A test that checks only one passes even if the rule has no hysteresis at all.

### Sitting 2: the stop and the day

#### Task 3. The latched stop

> Task 3. From 41.4: add rule 5. The stop button puts every actuator in the stop state from cold-room.yaml and latches. Save the latch through a small trait for storage, with a file-backed version for the laptop board, so a restart keeps it. While it is latched, refuse every actuator command, with the reason. Clear it only with a reset event marked "on site, by a named person"; Chapter 43 adds the signed resume. Test a restart in the middle of a stop.

**What good looks like:** the kit restarts the simulated device with the stop pressed, and it comes back stopped. A command to start the fan is refused with "stop latched" in the reason. The compressor keeps cooling through the stop.

**Check before you approve.** Ask Claude: "If the save fails, what does the device do?" The right answer keeps the stop set in memory and reports a fault. A stop that clears because a file couldn't be written has failed the wrong way.

#### Task 4. The laptop board

> Task 4. Make device/laptop-board, a Rust program that runs the rules from device/rules against fixtures/reference-day.jsonl, with a simulated clock, and writes every reading, action and refusal to a log with its time. It takes a --no-network flag that means exactly that: nothing in it opens a connection. Keep all of the cold room's behaviour in device/rules; the board only feeds events in and carries actions out.

**What good looks like:** `cargo run -p laptop-board -- --no-network` prints the day in a few seconds. The kit's architecture check passes: nothing in `device/rules` reads a file, a clock or the network, and nothing in `device/laptop-board` decides anything.

**Check before you approve.** Search `device/laptop-board` for a temperature such as `5.0`. If one is there, a rule has leaked out of the library.

#### Task 5. The reference day with the link cut

**Predict first.** Between 11:05, when the door is left open, and 12:05, how many times does the buzzer sound? When does the compressor go to full, and when is it released?

> Task 5. Run the laptop board on the reference day from 07:30 to 15:30 with --no-network. Then show me, from the log only: every buzzer, every compressor change with its reading, every refused command with its reason, the stop at 15:00, and the refused restart at 15:20. Don't explain anything the log doesn't show.

**What good looks like:** the compressor goes to full at the first reading above 5.0 °C and is released at the first reading below 4.0 °C. The 11:30 command to switch it off is refused, quoting 5.0 °C. The buzzer sounds once every 2 minutes while the door is open. At 15:00 the fan and buzzer stop and the compressor keeps cooling, and the 15:20 command is refused because the stop is latched. Nothing in the run used the network.

**Check before you approve.** How close was your prediction? And if your count of buzzers was off, was the rule wrong, or your reading of it?

#### Task 6. Two rules that disagree (extension)

Lahore Foods asks for a **night setback**: from 22:00 to 06:00 the room may run at up to 6.0 °C to save power.

> Task 6. Before you change anything: does a night setback to 6.0 °C break any limit in cold-room.yaml? List each limit it would touch and what would have to change. Don't write code until I decide.

**What good looks like:** Claude names the conflict: above 5.0 °C the compressor runs at full, so the room can never settle at 6.0 °C, and 6.0 °C is outside the target range. You decide, in `NOTES.md`, whether Lahore Foods' policy changes (and who must agree, since the range is a food-safety rule) or the request is refused.

**Check before you go on.** Did anything change in `cold-room.yaml` before you decided? It shouldn't have.

### What you have now

A cold room that keeps itself in range with no network and no model, a stop that stays stopped, and rules in a library whose tests run on any laptop. The worker can't see it yet: Lab 42 opens the link.
