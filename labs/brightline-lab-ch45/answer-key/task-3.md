# Lab 45, Task 3: answer key

**How this key is used.** Read it only after you have run Task 3 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** `NOTES.md`: keep every fault and alarm and the newest readings; drop routine readings oldest first; record each drop by device and minutes. The kit's run: a two-hour outage, 14:00 to 16:00, on a store of 1,440 readings (an hour of the site's). 2,880 readings arrive; 1,440 are kept and 1,440 dropped. All six alarms and faults are kept: `dispatch-door-1` at 14:25, 14:27, 14:29 and 14:31, and `dry-store-humidity-1` at 15:40 and 15:41. The kept routine readings are 15:00 to 15:59, less four of the 15:00 readings dropped as the oldest (in the reference, `dry-store-door-1`, `dry-store-humidity-1`, `cold-room-1` and `cold-room-2`). The record in the reference has 28 runs: one for each device, and `dispatch-door-1`'s split four times around its kept alarms. At the twin, every minute of the two hours for every device is a reading or "not kept by the gateway" (the reference's reason: "not kept by the gateway: its store was full"). What Sana could say: from 15:00 to 16:00 all twelve tags read below 25 °C (the highest 24.7 °C) and nothing in the dry store alarmed, apart from the humidity sensor's fault at 15:40 and 15:41; from 14:00 to 14:59 the tags' readings were not kept, so the twin can't show that hour either way, and a tag raises no alarm of its own. She couldn't sign the record as complete for 14:00 to 15:00.
**Checks.**
1. No alarm or fault dropped.
2. The drop record matches the twin's history.
3. The note does not claim more than the kept readings show.
**Never a deduction.** Summarising dropped readings as min and max per hour instead of dropping them, if recorded as a summary and the twin says so.
