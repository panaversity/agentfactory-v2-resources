## Task 0
**Expected.** Labs 32 to 41 pass (138 tests). The kit's 11 tests for Tasks 1 to 6 fail (no link, no twin, no gap handling, no reference file, no adapter, no chiller driver); Task 7 is skipped (1).
**Checks.**
1. Task 1's two tests and the device's side of Task 3 need only the device and the kit's own server (`device/kit42`), never the twin: they fail because the laptop board still refuses to run without `--no-network`. Task 2's three tests and the twin's side of Task 3 (two tests) need the twin, in the Workers runtime. Task 4 needs both, because the twin and the device read the one reference file. Tasks 5 and 6 need neither: they are the worker's `src/devices/`. Task 7 needs a deployed twin.
**Never a deduction.** Running `cargo test` as well.

## Task 1
**Expected.** `NOTES.md`: the device opens the link; identity comes from the key, checked by the twin's challenge; a wrong certificate means no link, a logged refusal, rules still running. One link for the run, with growing backoff on reconnect. The network code sits in its own crate that the board uses (the reference's `device/link`), so Lab 41's kit still finds none in `device/laptop-board`. The envelope has `type`, `seq`, `taken_at`, `mono_ms` and `body`, and no identity fields. Against the wrong-certificate server: refusal naming the host, no link, rules running.
**Checks.**
1. The kit's wrong-certificate test passes.
2. The learner can point to the line that checks the certificate (in the reference, `ClientConfig::builder().with_root_certificates(roots)` in `device/link/src/lib.rs`), and a test fails when it is weakened: swapping it for a verifier that accepts any certificate fails the kit's wrong-certificate test, and dropping the test issuer from the roots fails the first Task 1 test.
3. A body with a `device` field is refused by the envelope schema.
**Never a deduction.** Using a different backoff schedule.

## Task 2
**Expected.** The Durable Object is named `org:<orgId>:site:<siteId>` from the identity behind the key. It keeps reported, desired, revision, online and audit. Hibernation with an automatic ping response; the local log shows pings not waking it. Refusals: expired, old revision, offline, stop latched, outside limits, each with a reason. Config in `twin/cloudflare.config.ts` with `exports.durableObject({ storage: "sqlite" })` and a KV namespace for the device enrollments. The revision rises on an accepted command, on a change to the door, compressor, fan or stop the device reports, and once at each link's reconcile; not on the first report, and not for readings that change nothing.
**Checks.**
1. The name comes from verified identity only.
2. The revision-17-at-18 command is refused, with both numbers in the audit.
3. Pings do not wake the object: the kit counts the messages the twin woke for, and a ping adds none. In `npm run twin`'s log, a line for each wake, and none for a ping.
**Never a deduction.** Extra audit fields.

## Task 3
**Expected.** Prediction: ten readings, at 14:00 to 14:09; the 14:03 command refused as offline. Result: ten readings stored once each, also after the second send (21 for the whole file); 14:03 refused "offline", since 14:00:41; one audited gap 14:00:41 to 14:10:22; one revision rise at reconnect (2 to 3); no queued command. The device kept eleven readings, 14:00 to 14:10, because 14:10:00 is taken before the link is back at 14:10:22. The 14:00:30 setpoint was accepted (the twin did not know yet) and expired at 14:01:30 during the gap: marked expired and audited, not retried. The 14:10:30 setpoint, decided on revision 2, is refused, naming 2 and 3. With the device's time of day moved by an hour and the monotonic clock unchanged, no command passes that shouldn't: the device's time of day decides nothing. Expiry is judged on the twin's clock, staleness by the revision, and the order of readings by `seq` and `mono_ms`; a command reaches the device with its expiry on the device's monotonic clock.
**Checks.**
1. Storage is keyed by device and `taken_at`.
2. Expired desired state from the gap is marked expired, not retried.
3. The learner names the monotonic clock (and the twin's own clock) as what saved them, not the device's time of day.
**Never a deduction.** Sending the buffered readings one message each instead of in one backlog message (the reference's way), if they go oldest first and each keeps its own time.

## Task 4
**Expected.** `cold-room.reference.yaml` generated from `cold-room.yaml`; the twin and `device/rules` read limits from it. Changing the off limit to 4.5 °C changes both refusals. No `5.0` literal left in the twin: the kit refuses any decimal number in `twin/src`'s code.
**Checks.**
1. One source for limits.
2. The kit's 4.5 °C test passes.
**Never a deduction.** Generating the other way round (yaml from the reference file), if there is one source.

## Task 5
**Expected.** `src/devices/adapter/` with read, write, describe and health; an architecture check that fails if the standard's name appears outside it; contract tests against the interface. The top comment says "ready for" the Model Hardware Standard and gives the date the claim was checked.
**Checks.**
1. The architecture check fails when the name is added elsewhere.
2. No claim of "built on" or "compliant".
**Never a deduction.** Naming the adapter's folder differently, if the check points to it.

## Task 6
**Expected.** The driver, `reference.yaml` with a page for every limit, and contract tests that the chiller passes with the cold room's suite. The manual's two easy-to-miss limits: the lowest setpoint is -35 °C (page 7), not the -40 °C shown in the specification table on page 2, which is the cabinet's rating; and the door must stay shut for the whole cycle (page 9), with no early release, so `door_release_after_min` (listed on page 4) must stay empty; page 9's 10-minute release is for service engineers only. The kit's Task 6 test checks both against the manual, and the cycle's 30 to 240 minutes (page 8). For every difference the learner fixed the reference file and added a test just past the manual's limit (for example -36 °C refused).
**Checks.**
1. Every limit cites a page.
2. Both easy-to-miss limits match the manual.
3. A status file older than 60 s makes the chiller offline.
4. `NOTES.md` says how many differences the learner found before the kit did.
**Never a deduction.** Finding fewer than two before the kit, if `NOTES.md` says so honestly.

## Task 7 (extension)
**Expected.** The twin deployed with the Cloudflare CLI, commands shown before each run, no key in the folder or chat; the gap test passes against the deployed twin with the certificate checked by the system's list. Then the twin is deleted, or `NOTES.md` says it is live.
**Checks.**
1. No secret in any file or in the conversation.
2. The deployed twin's state is recorded.
**Never a deduction.** Choosing not to deploy.
