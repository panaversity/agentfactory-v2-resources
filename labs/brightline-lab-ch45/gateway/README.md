# The gateway (Lab 45)

Empty in the download: Task 1 builds it here, in TypeScript, with the packages the lab already has (and Node's own
`node:sqlite`, `node:crypto` and `node:fs`). It runs on your laptop as a program, standing in for the small Linux
computer on Lahore Foods' site (a Raspberry Pi Zero 2 W in the bootcamp).

What it does, and what it never does, is 45.1's table: you write your own in `NOTES.md` first. What the kit calls is
in `AGENTS.md` ("What the kit calls"): `gateway/src/index.ts` exports `brokerConfig` (the broker's three files) and
`createGateway`; Task 5 adds `gateway/src/rollout.ts`.

**The broker.** On the site the gateway runs Mosquitto. The kit can't start a real Mosquitto on every laptop, so it
starts a stand-in (`StandInBroker` in `tests/kit45-helpers.ts`) that loads the three files your gateway writes,
`mosquitto.conf`, the password file and the ACL file, and enforces them as Mosquitto does. The same three files are
what you would copy to a real gateway; check them against a real Mosquitto before you do.
