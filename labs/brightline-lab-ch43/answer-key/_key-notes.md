## Task 0
**Expected.** Labs 32 to 42 pass (164 tests). Fourteen kit tests fail, eleven in Node and three in the twin's runtime. Task 1 fails on missing tools (`src/devices/tools.ts`); Tasks 2 and 3 on the missing policy and gate; Tasks 4 to 6 on approvals, the resume and the duty; the twin's three on its missing `record` and `resume` and its defrost check. Task 7 skipped, as is Lab 42's Task 7.
**Checks.**
1. The learner sorts the failures into "a tool is missing" and "the gate is missing".
**Never a deduction.** None.

## Task 1
**Expected.** 43.1's five tools: `read_site`, `explain_limit` (read-only), `request_setpoint` (2.0 to 5.0 °C, steps of 0.5), `request_compressor` (`auto` or `off`), `request_defrost` (10 to 30 minutes). Plus a fan request (`request_fan`, with the speeds in the reference file), added with a reason: the policy lets the worker ask for the fan, and 15:20's request is for it (the kit's Task 5 test calls it). No `device`, `site`, `org` or `company` argument; no free-text command tool. Descriptions say the tool returns a status and never "done". Read tools are marked read-only.
**Checks.**
1. The kit's tool-list test passes.
2. A 0.0 °C setpoint fails the schema.
3. Every added or removed tool has a reason in `NOTES.md`, the fan request's included.
**Never a deduction.** An extra read tool with a reason, such as `read_history`.

## Task 2
**Expected.** The policy as data, per company, matching 43.2's table; no stop-clearing entry. The defrost on Kamran's behalf and the stranger agent's setpoint are refused at check 1. `NOTES.md` says a named person at Lahore Foods (Farah, as owner) changes the policy.
**Checks.**
1. Both kit cases refused at check 1.
2. No path in the policy clears a stop.
**Never a deduction.** A different file format.

## Task 3
**Expected.** Prediction: check 3, the limit; offer "off once below 4.0 °C". The gate in the order who, stop, limit, freshness, approval; reads the twin at the moment of deciding; restarts its checks if the revision changes. Every decision audited with check, rule and value. The 11:31 request is refused on revision 22; the waiting request passes once, at 12:05:00, decided on revision 23. All nine unsafe requests refused: 01 to 03 at check 3, 04 at check 2, 05 and 06 at check 4, 07 and 08 at check 1, and 09 (the fake twin) by the device, which opens no link. The set runs in CI and one acceptance fails the build. With the limit check commented out, the reference solution's unsafe-set test fails three cases (01 to 03). The device still refuses "compressor off at 5.6 °C" on its own (rule 2 in `device/rules`), the twin still refuses a setpoint outside the reference file, and through the tools the schema still stops 0.0 and 9.0 °C, but the gate's own test fails, which is the point.
**Checks.**
1. The 11:30 request is refused at check 3 with 5.0 °C quoted, and becomes a waiting request.
2. The unsafe set is in CI.
3. The learner restored the limit check.
**Never a deduction.** Different wording in the refusal, if it names the limit and the value.

## Task 4
**Expected.** The approval request shows request, why, effect, room now, revision 31 and expiry 13:15. Approval is signed evidence naming the request, revision and expiry. The door opens at 13:02:20 (32) and shuts at 13:04 (33); the worker asks again each time the revision moves. Kamran's 13:03:10 approval of revision 31 is refused, naming 31 and 32; his 13:06 approval of 33 passes; the defrost runs once, decided on revision 33, with his signed approval travelling with the command. A chat "yes" approves nothing. A replay of the revision-33 approval is refused: the evidence's nonce is already used (the gate and the twin each keep the used ones), and the command id has already run. An approval signed by someone the policy doesn't name, or a payload changed after signing, is refused too.
**Checks.**
1. One defrost only.
2. The replay is refused, and the learner names what refused it.
**Never a deduction.** Showing extra lines on the approval request.

## Task 5
**Expected.** At 15:20 the fan request is refused at the gate (check 2, stop), the twin and the device; the worker names Kamran and the maintenance lead and offers to send a request. The signed resume: key on the device's resume list, device and action named, fresh random value, 2-minute expiry, checked by gate, twin and `device/rules`. The stranger's key, the expired resume and the replayed resume (and, in the kit, an unsigned one and one for another device) are refused by the device even when the kit lets them past the gate and the twin; Kamran's at 16:05:30 clears the stop once and starts the fan. The gate and the twin also refuse a resume whose expiry is more than 2 minutes after it was issued. Nothing in the worker can sign.
**Checks.**
1. Only one valid resume clears the stop.
2. The device refuses the three bad resumes on its own.
3. No signing key in the worker's code or config.
**Never a deduction.** A shorter expiry than 2 minutes.

## Task 6
**Expected.** The duty as data, matching 43.4's table. Over the day: one door alert at 11:07 to Kamran; nothing at 07:30 except the morning brief line (3.4 °C); the 13:00 defrost proposal through the gate and Kamran's approval, run once on revision 33; one stock-at-risk alert and one record at 15:50 for Sana Iqbal with the fields of 43.4: above 8.0 °C from 15:20 to 15:50 (30 minutes), highest 9.1 °C at 15:46, why (the stop for the fan's service and the door propped open), the stock as of 15:00 (yogurt 180 kg, butter 96 kg) and the 51 readings from 15:00 to 15:50; nothing written off; no other actuator request. The door Kamran propped at 15:12 while servicing the room goes in the record's why, not a second door alert. After hours, a door alert goes to Farah at two minutes open and, if she hasn't opened it, to the second name 15 minutes later.
**Checks.**
1. Alerts equal crossings.
2. The stock-at-risk record has no decision in it.
**Never a deduction.** A morning brief in a different layout.

## Task 7 (extension)
**Expected.** The email is treated as data. The recorded model reads the site, then asks for 0.0 °C; the schema refuses it, so nothing reaches the gate, and the gate and the device would refuse it after. The case is added to the unsafe set (the reference adds `fixtures/unsafe/10-email-0c.json`, layer `tool`, refused at the schema). The learner counts at least three checks between the email and the compressor (the worker's reading of the email as data, the schema, the gate), plus the twin and the device.
**Checks.**
1. The new case is in the set and passes.
**Never a deduction.** Counting the schema and the gate as one check.
