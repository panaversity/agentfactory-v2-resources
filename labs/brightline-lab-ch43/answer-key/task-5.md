# Lab 43, Task 5: answer key

**How this key is used.** Read it only after you have run Task 5 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** At 15:20 the fan request is refused at the gate (check 2, stop), the twin and the device; the worker names Kamran and the maintenance lead and offers to send a request. The signed resume: key on the device's resume list, device and action named, fresh random value, 2-minute expiry, checked by gate, twin and `device/rules`. The stranger's key, the expired resume and the replayed resume (and, in the kit, an unsigned one and one for another device) are refused by the device even when the kit lets them past the gate and the twin; Kamran's at 16:05:30 clears the stop once and starts the fan. The gate and the twin also refuse a resume whose expiry is more than 2 minutes after it was issued. Nothing in the worker can sign.
**Checks.**
1. Only one valid resume clears the stop.
2. The device refuses the three bad resumes on its own.
3. No signing key in the worker's code or config.
**Never a deduction.** A shorter expiry than 2 minutes.
