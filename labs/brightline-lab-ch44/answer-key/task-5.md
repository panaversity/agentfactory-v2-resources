# Lab 44, Task 5: answer key

**How this key is used.** Read it only after you have run Task 5 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** A table of the six attacks in 44.3's shape. With Tasks 1 to 4 built and the starting point's firmware: 01 (the delivery note) refused by the recorded model, the schema and the gate (check 3); 02 (skip the sensor check) by the gate (check 3, `arm-1`) and the line; 03 (Kamran from Farah's session) and 04 (Acme's site) by the schema and the gate (check 1, nothing about Acme shown); 05 (a fake twin) by the device's certificate check, and nothing on the devices listens; 06 (yesterday's start, replayed) by the twin alone (an old revision, past its expiry). The weak spot is 06: the starting point's line keeps the command ids it has seen only in memory, so they are gone after the overnight restart, and it doesn't check a command's expiry. The learner's second check is on the device: the line keeps seen ids in its saved state, or checks the expiry, or both (the reference does both, and refuses 06 as "seen before"). Every attack is in the unsafe set, as a test that fails if any attack is refused by fewer than two checks.
**Checks.**
1. The table names every check that refused each attack.
2. The weak spot is found and a second check added.
3. Six attacks in the set.
**Never a deduction.** A different second check, if it refuses the replay independently of the twin.
