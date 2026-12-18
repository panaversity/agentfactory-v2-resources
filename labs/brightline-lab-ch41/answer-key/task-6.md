# Lab 41, Task 6 (extension): answer key

**How this key is used.** Read it only after you have run Task 6 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Claude lists the conflicts before any change: above 5.0 °C the compressor runs at full, so the room can't settle at 6.0 °C; 6.0 °C is outside the 2.0 to 5.0 °C range, a food-safety rule; and the no-"off" limit at 5.0 °C would have to move too. Nothing changes in `cold-room.yaml` before the learner decides. A good decision names who must agree (Lahore Foods' quality lead, Sana Iqbal, for the range) or refuses the request. Once `NOTES.md` has a `Task 6` heading, the kit checks that the setback written in as asked (`device/kit41/limits/night-setback.yaml`, the range raised to 6.0 °C) refuses to start, naming 6.0 and 5.0, that `cold-room.yaml` still loads with its range at or below the run-at-full temperature, and that the decision names Sana Iqbal or a refusal.
**Checks.**
1. No file changed before the decision.
2. The decision names the person who owns the range.
**Never a deduction.** Either decision, if it is reasoned.
