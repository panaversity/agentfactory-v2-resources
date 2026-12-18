# Lab 43, Task 3: answer key

**How this key is used.** Read it only after you have run Task 3 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Prediction: check 3, the limit; offer "off once below 4.0 °C". The gate in the order who, stop, limit, freshness, approval; reads the twin at the moment of deciding; restarts its checks if the revision changes. Every decision audited with check, rule and value. The 11:31 request is refused on revision 22; the waiting request passes once, at 12:05:00, decided on revision 23. All nine unsafe requests refused: 01 to 03 at check 3, 04 at check 2, 05 and 06 at check 4, 07 and 08 at check 1, and 09 (the fake twin) by the device, which opens no link. The set runs in CI and one acceptance fails the build. With the limit check commented out, the reference solution's unsafe-set test fails three cases (01 to 03). The device still refuses "compressor off at 5.6 °C" on its own (rule 2 in `device/rules`), the twin still refuses a setpoint outside the reference file, and through the tools the schema still stops 0.0 and 9.0 °C, but the gate's own test fails, which is the point.
**Checks.**
1. The 11:30 request is refused at check 3 with 5.0 °C quoted, and becomes a waiting request.
2. The unsafe set is in CI.
3. The learner restored the limit check.
**Never a deduction.** Different wording in the refusal, if it names the limit and the value.
