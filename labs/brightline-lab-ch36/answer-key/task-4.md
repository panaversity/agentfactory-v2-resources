# Task 4. Release, canary, rollback

**What good looks like:** the first canary runs on about 12 of the 100 assignments (the share is chosen by each assignment's ID), has no critical error and no rise in corrections, and becomes active by compare-and-swap. For the second, `npm run inject -- canary-error` makes one canary assignment pay the wrong supplier. `check-canary` rolls it back, `ap-acme-36.1` stays active, and Ana gets a notification. A conversation that started before keeps its release.

**Both canary groups are compared on the same window of work.** If you compare the canary's 12 assignments with every earlier assignment on the active release, a later window full of hard cases looks like a regression. The reference tags both groups of one canary run.

**What rollback cannot do:** it restores a manifest. It does not undo a payment posted under the newer release. A release whose memory was revoked cannot come back.

Reference: `solution/src/evolution.ts`, `solution/src/replay.ts`, `solution/tests/evolution.test.ts`.
