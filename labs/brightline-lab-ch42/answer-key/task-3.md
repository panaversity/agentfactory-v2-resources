# Lab 42, Task 3: answer key

**How this key is used.** Read it only after you have run Task 3 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Prediction: ten readings, at 14:00 to 14:09; the 14:03 command refused as offline. Result: ten readings stored once each, also after the second send (21 for the whole file); 14:03 refused "offline", since 14:00:41; one audited gap 14:00:41 to 14:10:22; one revision rise at reconnect (2 to 3); no queued command. The device kept eleven readings, 14:00 to 14:10, because 14:10:00 is taken before the link is back at 14:10:22. The 14:00:30 setpoint was accepted (the twin did not know yet) and expired at 14:01:30 during the gap: marked expired and audited, not retried. The 14:10:30 setpoint, decided on revision 2, is refused, naming 2 and 3. With the device's time of day moved by an hour and the monotonic clock unchanged, no command passes that shouldn't: the device's time of day decides nothing. Expiry is judged on the twin's clock, staleness by the revision, and the order of readings by `seq` and `mono_ms`; a command reaches the device with its expiry on the device's monotonic clock.
**Checks.**
1. Storage is keyed by device and `taken_at`.
2. Expired desired state from the gap is marked expired, not retried.
3. The learner names the monotonic clock (and the twin's own clock) as what saved them, not the device's time of day.
**Never a deduction.** Sending the buffered readings one message each instead of in one backlog message (the reference's way), if they go oldest first and each keeps its own time.
