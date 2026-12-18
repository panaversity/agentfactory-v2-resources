# Lab 45, Task 2: answer key

**How this key is used.** Read it only after you have run Task 2 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Prediction: 24 × 40 × 150 bytes = 144,000 bytes, about 144 KB. (The fixture's 960 outage lines are 149,860 bytes, about 156 bytes each, so the estimate is close.) Result: 960 readings at the twin, 40 for each device, one in each of its minutes with its own time. At the 14:20 restart the store holds 504 (24 × 21) and the restarted gateway finds all 504 on disk. On reconnect the batch with 14:39's readings loses its confirmation once and is sent again; the twin stores each reading once (in the reference, with batches of up to 200, 160 readings arrive twice). Oldest first: the outage's readings reach the twin before any from after 14:40. The 14:15 command is refused by the twin as offline and no board receives it; nothing of it is in the gateway's folder. After 14:40 a fresh command reaches `cold-room-2`; one past its expiry, and one for a device that isn't enrolled, are refused at the gateway, and neither is kept. The store, in the reference, is one SQLite file (`store.db`, `node:sqlite`, WAL with `synchronous = FULL`), a minute's readings written in one transaction; a batch is deleted only when the twin confirms it. On a power cut mid-write the transaction is kept whole or not at all: the minute still in memory is lost, nothing written is, and nothing unconfirmed has been deleted. The kit's restart abandons the gateway after a minute's write; it does not cut the power mid-write, so that half is the store's promise, not this lab's test.
**Checks.**
1. 960 readings, each stored once.
2. No command stored, sent or refused.
3. The learner's answer about a power cut says what the test shows and what it doesn't.
**Never a deduction.** A store in plain append-only files instead of SQLite. A different batch size, and so a different count of readings sent twice.
