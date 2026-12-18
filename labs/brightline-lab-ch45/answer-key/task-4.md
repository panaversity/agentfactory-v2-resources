# Lab 45, Task 4: answer key

**How this key is used.** Read it only after you have run Task 4 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** Two slots and a bootloader: in the reference, `slot-a.json`, `slot-b.json` and `boot.json` in the board's folder. 1.4.0 signed with the trusted key installs into the other slot; 1.3.2 still runs and 1.4.0 waits for the next start. Refused, each with its reason, and nothing installed: unsigned ("unsigned: the image came with no signature"), signed with a key the board doesn't trust ("signed with someone-else, a key this board doesn't trust"), an image changed after it was signed ("the signature does not match the image"), and 1.3.1 ("older than the version it runs"). A production board whose trust list names the test key by mistake still refuses the test-signed image ("a production board runs only firmware signed with a production key") and installs the production-signed one. The release keys, test and production, are made by `scripts/sign.mjs` in the kit's temporary folder outside the lab folder; no private key and neither release key is anywhere in the lab folder. The board holds public keys only, written at the factory (`flash --trust`).
**Checks.**
1. All four refusals, each with its reason.
2. No release key in the repository, the chat or any log.
**Never a deduction.** A different signature scheme, if the board checks it before installing.
