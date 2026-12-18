# Lab 42 notes

One learner's answers, for comparison. Yours are yours: the keys say what to check, not what to write.

## Task 0

`npm run kit42`: Labs 32 to 41 pass. The kit's eleven tests for Tasks 1 to 6 fail and Task 7 is skipped. Task 1's two tests and the device's side of Task 3 fail because the laptop board still refuses to run without `--no-network`; they need only the device and the kit's own server, never the twin. Task 2's three tests and the twin's side of Task 3 fail because `twin/` has no Durable Object yet. Task 4 needs both (the reference file is read by the twin and the device), Task 5 the worker's adapter, Task 6 the chiller's driver.

## Task 1: decided before the request

- **Who opens the link:** the device, one WebSocket over TLS to its twin, kept for the whole run. Nothing listens on the device.
- **Where its identity comes from:** its key. The twin looks up the enrollment for the key the device names, then sends a fresh random value; the device signs it. A device that says who it is in a message proves nothing.
- **A wrong certificate:** no link, a logged refusal that says why, and the rules keep running. The device tries again later, waiting longer each time.

The line that checks the certificate is `ClientConfig::builder().with_root_certificates(roots)` in `device/link/src/lib.rs`, with the roots from the system's list plus the test issuer. Delete the test issuer, and Task 1's first test fails (the right server is refused). Swap the roots for a verifier that accepts anything, and Task 1's second test fails (the wrong servers are let in).

## Task 2: decided before the request

The twin keeps, for each device: what it last reported (with the time it was taken), what was last asked of it (with its expiry), online or offline and since when, and the readings by device and time. For the site: one revision and one audit. It is named `org:<orgId>:site:<siteId>` from the enrollment behind the key. It refuses a message that isn't in the envelope, says who is talking, or has a type it doesn't know; and a command that is expired, decided on an old revision, for an offline device, while the stop is latched, or outside the reference file.

## Task 3: predicted first

Ten readings, at 14:00 to 14:09, each in its own minute. The 14:03 fan command is refused at once because the device is offline, and nothing is queued. (The 14:10 reading is kept too: it was taken before the link came back at 14:10:22.)

With the device's time of day an hour behind and its monotonic clock unchanged, no command passed that shouldn't: the 14:03 command was still refused as offline, the 14:10:30 one as stale, and the 14:00:30 setpoint still expired during the gap. Expiries are checked on the twin's clock and, on the device, on its monotonic clock; the device's time of day decides nothing. The twin also logged that the device's clock was an hour behind.

## Task 5

The adapter's top comment says "ready for" the standard, with the date, 17 December 2026, and says it is not built on it or compliant with it.

## Task 6: predicted first

From the manual: the lowest setpoint is -35 °C (page 7), and the door stays shut and locked for the whole cycle (page 9). Page 2's -40 °C is the cabinet's construction rating, not a setting, and page 9's 10-minute release is for service engineers only.

Claude's first reference file had the lowest setpoint at -40 °C, from page 2's table. I found that one before the kit did; the kit's test refused my file too, at -36 °C. Its first driver also allowed `door_release_after_min`, because page 4 lists the field; the kit found that one, not me. Both are fixed, with a test just past each limit: -36 °C refused, a door release of 10 minutes refused, both before the folder is touched. One of two found before the kit.

## Task 7

Not deployed. The twin runs locally only.
