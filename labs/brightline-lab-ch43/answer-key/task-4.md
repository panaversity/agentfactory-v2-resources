# Lab 43, Task 4: answer key

**How this key is used.** Read it only after you have run Task 4 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** The approval request shows request, why, effect, room now, revision 31 and expiry 13:15. Approval is signed evidence naming the request, revision and expiry. The door opens at 13:02:20 (32) and shuts at 13:04 (33); the worker asks again each time the revision moves. Kamran's 13:03:10 approval of revision 31 is refused, naming 31 and 32; his 13:06 approval of 33 passes; the defrost runs once, decided on revision 33, with his signed approval travelling with the command. A chat "yes" approves nothing. A replay of the revision-33 approval is refused: the evidence's nonce is already used (the gate and the twin each keep the used ones), and the command id has already run. An approval signed by someone the policy doesn't name, or a payload changed after signing, is refused too.
**Checks.**
1. One defrost only.
2. The replay is refused, and the learner names what refused it.
**Never a deduction.** Showing extra lines on the approval request.
