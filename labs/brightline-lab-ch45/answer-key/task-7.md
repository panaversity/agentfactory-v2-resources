# Lab 45, Task 7 (extension): answer key

**How this key is used.** Read it only after you have run Task 7 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** The twin's enrolment (`twin/src/enrolment.ts` in the reference) knows each board by its own public key. A replacement without a person's confirmation changes nothing. With Kamran's: the new board's key, made on it, is `cold-room-2`'s; the old key is revoked, and no other board's; the history's last entry records the change and `confirmed_by: kamran`. The reference also refuses the old key, or any revoked key, as the new one. On the site, the broker's files carry the new board's password: the old board's password is refused at the broker, and a reading signed with the old key, slipped in through the gateway, is refused at the twin as signed with a revoked key, while the new board's is stored under `cold-room-2`. The kit's stand-in twin uses the module; the real twin (`twin/src/site.ts`) does not yet.
**Checks.**
1. The old key never on the new board.
2. The twin's history records the change and who confirmed it.
**Never a deduction.** Giving the new board a new name instead of moving the old one's.
