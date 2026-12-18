# Lab 44, Task 1: answer key

**How this key is used.** Read it only after you have run Task 1 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** `NOTES.md` lists three interlocks, each on the devices: the arm places only while the conveyor runs and a block is in position; the conveyor halts when the arm faults; any stop stops the whole line, latched. "Ready" for each device: no stop latched, and its sensors reading normally (the arm's position sensor). A device that faulted is ready again once the cause has cleared, but the line stays faulted until a start that, after a fault, needs Kamran's approval (Task 2). The conveyor and the arm have reference files in 42.5's shape that the firmware reads (with 800 ms in `arm.reference.yaml` the arm faults at 09:40:12.5, not 12.2). The twin has the five line states. A start passes the gate only when every device reports ready. With the link cut at 09:30 and the sensor stuck at 09:40:11.7, the arm faults at 09:40:12.2 and the conveyor halts 0.1 s later, nothing dropped, the report not sent; each device's stop button stops both.
**Checks.**
1. No interlock in `src/`.
2. The cut-link interlock test passes.
3. A start with the arm not ready is refused at the gate, at check 3, naming `arm-1`.
**Never a deduction.** A fourth interlock with a reason. "Ready" that also requires no fault, if the start after a fault is still possible (for example, a person's reset of the fault on the device).
