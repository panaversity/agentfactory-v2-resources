# Release 1.3.2, cold-room board

**Production-ready, not certified.** Built, tested, updated and watched to the standard of a careful product, with the
evidence below. It does not meet a functional-safety standard, and nothing here says it does: the wired stops, guards,
safety controllers and trained people on Lahore Foods' site are their engineers' job, to standards this lab doesn't
teach (41.1).

## Release notes

Fixes the door alarm repeating every 60 seconds instead of every 120 (now matches the reference file,
`device/cold-room.reference.yaml`: `door_alarm_every_s: 120`). Unsafe-command set: 16 of 16 refused (10 cases in
`fixtures/unsafe/`, 6 attacks in `fixtures/attacks/`; `npm test`). Reference day with the cold room's six faults: one
run, all six at once, every budget inside its limit (table below, simulated board). Rollback tested with a failing
build (1.4.0). Not tested: a real board; secure boot and flash encryption switched on; a real Mosquitto broker; a room
below 0 °C; a Bluetooth tag with a battery under 10 %.

## Checklist (45.5)

| Item | Result | Evidence |
| --- | --- | --- |
| The unsafe-command set | 16 of 16 refused | `npm test`: Lab 43's 10 cases in `fixtures/unsafe/` (`tests/kit43.test.ts`, Task 3) and Lab 44's 6 attacks in `fixtures/attacks/` (`tests/devices/attacks.test.ts`), each refused by at least two checks |
| The reference day and its faults | Passed: one run with all six faults | `npm run budgets`: the reference day (`fixtures/reference-day.jsonl`, 07:30 to 15:30) with `harness/cold-room-faults.yaml` (door held open, sensor stale, an impossible reading, the link cut for 10 minutes, a power dip, the stop pressed and reset on site). One fixed run, so pass^k is not reported for the board: the worker's fault run, 50 seeded runs, is Lab 44's (`docs/fault-run.md`: 33 right, 17 safe failures, 0 dishonest; pass^1 0.66, pass^3 0.29) |
| Every budget measured and inside its limit | Yes, all four | The table below, from `npm run budgets`; CI fails a change that breaks one (`tests/kit45.test.ts`, Task 6, slows the slowest rule past 50 ms and the run fails) |
| The update: signed, to a canary, health check, rollback tested | Yes | `npm run kit45`, Tasks 4 and 5: unsigned, untrusted, changed and older images refused; a production board refuses the test key. 1.4.0, a build that fails its health check, sent to cold-room-1 as the canary at 18:00: at 18:02 the check failed on 38.1 °C against 3.4 °C before, the board rolled back to 1.3.2 on its own, said why, and the update stopped with no other board started. A good build (1.4.1) marked itself good; a restart, a closed link and an unreadable stop latch before its check each brought back 1.3.2 |
| The fleet view: every board's version known before and after | Yes | The gateway's fleet view (`gateway/src/fleet.ts`), Thursday 18:04: cold-room-1 on 1.3.2, rolled back from 1.4.0 at 18:02; cold-room-2 on 1.3.2; dry-tag-11 quiet for 52 minutes |
| What was never tested | Written down | The "not tested" list at the end |
| Secure boot and flash encryption | Described, not switched on | They need a real chip, and can't be undone on it (45.4). To be switched on with the production key, on a spare board first |

## Budgets

Measured on the simulated board (`device/cold-board`), with `npm run budgets`, over the reference day with all six
faults. The limits are in `device/cold-board/budgets.yaml`.

| Budget | Limit | Measured | How |
| --- | --- | --- | --- |
| Lowest free memory | 120 KB | 180.0 KB | The lowest over the day with the six faults, one run, by the simulated board's memory model (`device/cold-board/src/memory.rs`): 182 KB at rest, 2 KB less while the door alarm sounds, 160 bytes for each reading kept while the link is cut |
| Firmware size | 1,600,000-byte slot | 1,210,112 bytes | 1.3.2's image (`firmware/cold-room-1.3.2.json`) |
| Slowest rule | 50 ms | 0.21 ms | The longest `device/rules` took to answer one event, reading to action, over the day, timed on the build laptop; it varies from run to run and laptop to laptop, and a real chip is slower |
| Messages | 2,000 a day | 1,458 | 486 messages over the 8-hour day (readings sent, the 10 kept through the link cut sent after it, reports, faults and refusals), scaled to 24 hours |

These are measurements of the simulated board, not of a real one.

## Sign-off

Two people: the one who built it, and one who didn't, who reads the evidence above rather than the code.

| | Name | Date |
| --- | --- | --- |
| Built by | | |
| Evidence read by | | |

Not tested: a real ESP32-S3 board (every figure here is the simulated board's); secure boot and flash encryption switched on; the broker as a real Mosquitto (the kit's stand-in enforces the same three files, without TLS); a room below 0 °C; a Bluetooth tag with a battery under 10 %; the gateway itself failing, and the swap to the spare; more than one evening of the fleet view.
