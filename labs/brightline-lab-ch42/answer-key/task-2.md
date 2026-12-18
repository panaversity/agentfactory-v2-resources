# Lab 42, Task 2: answer key

**How this key is used.** Read it only after you have run Task 2 and written your own answer in `NOTES.md`. It holds nothing a later task asks you to find.

**Expected.** The Durable Object is named `org:<orgId>:site:<siteId>` from the identity behind the key. It keeps reported, desired, revision, online and audit. Hibernation with an automatic ping response; the local log shows pings not waking it. Refusals: expired, old revision, offline, stop latched, outside limits, each with a reason. Config in `twin/cloudflare.config.ts` with `exports.durableObject({ storage: "sqlite" })` and a KV namespace for the device enrollments. The revision rises on an accepted command, on a change to the door, compressor, fan or stop the device reports, and once at each link's reconcile; not on the first report, and not for readings that change nothing.
**Checks.**
1. The name comes from verified identity only.
2. The revision-17-at-18 command is refused, with both numbers in the audit.
3. Pings do not wake the object: the kit counts the messages the twin woke for, and a ping adds none. In `npm run twin`'s log, a line for each wake, and none for a ping.
**Never a deduction.** Extra audit fields.
