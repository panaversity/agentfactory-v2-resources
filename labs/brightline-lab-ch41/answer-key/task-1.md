# Lab 41, Task 1: answer key

**How this key is used.** Read it only after you have run Task 1 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** `NOTES.md` holds the eight values before the request: range 2.0 to 5.0 °C; full above 5.0 °C until below 4.0 °C; no "off" above 5.0 °C; door alarm at 2 minutes then every 2 minutes, at most 10 seconds of sound; stock at risk above 8.0 °C for 30 minutes; readings every 60 s, stale after 180 s; safe state compressor on, fan on, buzzer off; stop state fan and buzzer off, compressor cooling (`on`). Sources: range and stock at risk are food-safety rules; the compressor limits and hysteresis are equipment; the alarm timing is Lahore Foods' policy. The kit's file also holds the sensor's plausible range, -30 to 50 °C (equipment), which Task 2's request names; it may be decided here or added in Task 2. `device/cold-room.yaml` uses the kit's keys (`AGENTS.md`), and `Limits::from_yaml` refuses a missing or unknown key and two limits that disagree.
**Checks.**
1. `cold-room.yaml` matches `NOTES.md` value for value, and Claude added no limit the learner did not decide.
2. Loading `device/kit41/limits/release-above-full.yaml` (release at 5.5 °C, run-at-full at 5.0 °C) refuses to start, and the reason names both values. The reference's reason: "the release temperature (5.5 °C) is not below the run-at-full temperature (5.0 °C): the compressor would never be released".
3. Every actuator has separate `commanded` and `measured` fields; after a reading of 5.1 °C the compressor is commanded `full` and its `measured` is still empty.
4. The tests were written before the code (the learner can show the first failing run).
**Never a deduction.** Comments, key order, or where in the file the sources are written (the key names themselves are the kit's); a source label the learner argues for.
