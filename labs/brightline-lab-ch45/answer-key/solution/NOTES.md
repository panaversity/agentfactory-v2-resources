# Lab 45 notes

One learner's answers, for comparison. Yours are yours: the keys say what to check, not what to write.

## Task 0

`npm run kit45`: Labs 32 to 44 pass (220 tests), and so does the kit's Task 0 test: its stand-in broker starts with a configuration of its own and enforces it. (No real Mosquitto: the kit's stand-in loads the three files the gateway writes and enforces them as Mosquitto does, without TLS, since it has no socket.) The kit's sixteen tests for Tasks 1 to 6 fail, and Task 7 is skipped (so is Lab 42's Task 7).

Which need what: Tasks 1 to 3 need the gateway (`gateway/src/index.ts` is missing). Task 4's three and Task 5's first two need only the firmware: the board installs anything over its one slot, so the slots, the refusals and the rollback all fail. Task 5's staged update needs both (`gateway/src/rollout.ts`, and the board's rollback to report). Task 6: the fleet view needs both; the budgets and CI need only the firmware (no `budgets` script); the release notes are a file, `RELEASE-1.3.2.md`.

## Task 1: decided first

| It does | It never does |
| --- | --- |
| Runs the site's broker (Mosquitto, TLS only, a password per board, topic rules) and hears the boards on it | Take a command from anything on the site that isn't the twin, through its own link |
| Hears the dry store's tags, and checks each reading's code with the key the tag was enrolled with | Trust, keep or forward anything from a device nobody enrolled: it asks Kamran |
| Runs the blast chiller's driver (Lab 42), because the chiller needs a computer beside it | Decide what a device may do: the gate and the twin decide; each device keeps its own limits |
| Holds the site's one link to the twin, and signs every batch with its own key | Hide a device: every board and tag is still its own device at the twin, with its own key and readings |
| Keeps every reading through an outage, on disk | Keep a command, or run one after it expired |

All 24 go behind it. The tags have to (they can't hold a link), and so does the chiller (its driver needs a computer). The two cold rooms have Wi-Fi and could keep their own links, as in Labs 41 to 44, but behind the gateway the site has one link to fail instead of three, and their readings are kept through an outage the same way as everyone else's. Each still signs its own readings, so the twin doesn't have to take the gateway's word for them.

The kit's run, 06:00 to 06:10: 240 readings, 10 from each of the 24 devices, in 10 signed batches. The twin's dry store: twelve tags, each with its own last reading, not an average. At 06:05:20 the 25th tag, `tag-c4e7`: nothing stored, nothing sent, and one message to Kamran, though it broadcast five times by 06:10: "A Bluetooth tag the site doesn't know, tag-c4e7, has been broadcasting since 06:05. Enrol it, or ignore it? Nothing from it is kept until it is enrolled." `dry-store-door-1` publishing on `cold-room-2`'s topic was refused by the broker and logged; so was its try at its own `cmd` topic.

## Task 2

Predicted: 24 × 40 × 150 bytes = 144,000 bytes, about 144 KB. (The fixture's 960 outage lines are 149,860 bytes, about 156 bytes a line, so close.)

Got: 960 readings at the twin, 40 for each device, one in each minute with its own time. At the 14:20 restart the store held 504 (21 minutes × 24), and the restarted gateway found all 504 in `store.db`. On reconnect the twin's confirmation of the batch with 14:39's readings was lost, so that batch went again at 14:41: 160 readings arrived twice and were stored once. The 14:15 command was refused by the twin as offline, and no board received it; nothing of it is in the gateway's folder.

Where the store is: `store.db` in the gateway's folder, a SQLite file (Node's own `node:sqlite`). The gateway writes a minute's readings in one transaction, with `synchronous = FULL`. If the power is cut mid-write, SQLite keeps all of that transaction or none of it: the readings still in memory for that minute are lost, nothing already written is, and nothing the twin hasn't confirmed has been deleted. The kit's restart shows the second part (504 before, 504 after); it doesn't cut the power mid-write, so the first is SQLite's promise, not this lab's test.

## Task 3: decided first

When the store is full: keep every fault and alarm, and the newest readings; drop routine readings, oldest first, by the device's own time. Record each dropped reading by device and time, show the record as runs of minutes by device, and send the runs to the twin as gaps with the reason "not kept by the gateway: its store was full".

The kit's run: a two-hour outage, 14:00 to 16:00, on a store of 1,440 readings. 2,880 arrived; 1,440 were kept and 1,440 dropped. All six alarms and faults were kept (dispatch-door-1's at 14:25, 14:27, 14:29 and 14:31; the humidity sensor's at 15:40 and 15:41). The kept routine readings are 15:00 to 15:59, with four of the 15:00:00 readings dropped as the oldest. The record has 28 runs: one for each device, and dispatch-door-1's split four times around its kept alarms. At the twin, every minute of the two hours for every device is a reading or "not kept by the gateway".

What Sana could say from the twin alone: from 15:00 to 16:00, all twelve tags read below 25 °C (the highest 24.7 °C), and no device in the dry store raised an alarm or a fault. From 14:00 to 14:59 the tags' readings were not kept by the gateway, so the twin can't show that hour either way; it can only show that nothing alarmed, and a tag doesn't alarm. She couldn't sign the record as complete for 14:00 to 15:00.

## Task 4

Two slots and a bootloader: `slot-a.json`, `slot-b.json` and `boot.json` in the board's folder. Refused, each with its reason: unsigned ("unsigned: the image came with no signature"), a key the board doesn't trust ("signed with someone-else, a key this board doesn't trust"), an image changed after it was signed ("the signature does not match the image"), and 1.3.1 ("1.3.1 is older than the version it runs (1.3.2)"). A production board whose trust list names the test key by mistake still refused the test-signed image ("a production board runs only firmware signed with a production key").

Where the production key is: only in the kit's temporary folder, during its test, and nowhere in this folder or this chat. `scripts/sign.mjs` won't make a key inside the lab folder. The board holds public keys only, written at the factory (`flash --trust`), so an update can't change what it trusts.

## Task 5

Predicted: compare every sensor with its possible range and with the last reading before the update; a wrong unit or scale moves it far in one step.

Got: 1.4.0 installed at 18:00:30, started on trial at 18:01:30; at 18:02 its health check failed: "temperature 38.1 °C is not possible: it read 3.4 °C before the update, more than 2.0 °C away". The board rolled back to 1.3.2 on its own, and read 3.4 °C again at 18:03. The reading of 38.1 never reached the rules. The staged update stopped: one board, cold-room-1, received 1.4.0, and a person pressing next a day later was refused.

1.4.0's change: thermo 2.4.1 to 3.0.0, whose `read()` returns °F. My prediction was enough, but only the "close to before" half: 38.1 °C is inside the sensor's range (−30 to 50 °C), so a range check alone would have passed it. A good build (1.4.1, with `.celsius()`) passed and marked itself good; a restart before its check, a link that didn't open and an unreadable stop latch each brought back 1.3.2.

## Task 6

The fleet view at 18:04: cold-room-1 on 1.3.2, 182 KB, 2 restarts, 18:04 3.4 °C, "Rolled back from 1.4.0 at 18:02: health check: temperature 38.1 °C is not possible ..."; cold-room-2 on 1.3.2, 181 KB, 0, 3.9 °C; line-arm, "Restart Wednesday 09:40, sensor fault"; dry-tag-07, 23.6 °C, battery 71 %; dry-tag-11, last 17:12, 24.0 °C, "No reading for 52 minutes", and no one asked.

Budgets (`npm run budgets`): lowest free memory 180.0 KB (limit 120), firmware 1,210,112 bytes of a 1,600,000-byte slot, slowest rule 0.21 ms (limit 50; it varies a little each run), 1,458 messages a day (limit 2,000). The kit's slowed copy failed the budget run with the slowest rule past 60 ms.

Read as Lahore Foods' engineer: every claim in `RELEASE-1.3.2.md` names its evidence; "production-ready, not certified" is the first line; the last line is what was never tested. The weakest claim is the slowest rule: a laptop's time, not a chip's.

## Task 7

The new board's key was made on it (the kit made a new pair; the old key never went near it). Without Kamran's confirmation the twin refused the change. With it: cold-room-2 is known by the new key, the old key is revoked, and the history says "replaced ... confirmed by kamran". The old board, back online: its password is gone from the broker, and a reading signed with its key, slipped in through the gateway, was refused at the twin as signed with a revoked key.
