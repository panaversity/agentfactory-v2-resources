# The complete solution

To see every test pass, unzip this key outside the lab folder, then from the lab folder (with the key's `answer-key/` folder copied next to it, or the paths changed to where you unzipped it):

```bash
cp -r answer-key/solution/gateway answer-key/solution/device answer-key/solution/twin answer-key/solution/package.json answer-key/solution/RELEASE-1.3.2.md answer-key/solution/NOTES.md .
```

Use a plain `cp -r`, which gives each copied file a new time. A copy that keeps the key's old times (`cp -a`, or an unzip straight over the lab) can leave `cargo` using its earlier build of `device/rules` or `device/cold-board`; if that happens, delete `device/target` and run again.

Then run `npm test` (or `npm run kit45` for this lab's kit alone), `npm run budgets`, and `cargo test` in `device/`. The reference passes 242 tests and skips 1: the 224 from Labs 32 to 44 and the kit's 18. The skipped one is Lab 42's Task 7, which needs a deployed twin (`TWIN_URL`). `cargo test` in `device/` passes 41 tests (the starter's 40, and one in `src/trust.rs`: a board with no role, or an unknown one, installs nothing). `npm run budgets` passes, and `bash scripts/check-architecture.sh` passes.

It is one way to build the lab, not the only way:

- `gateway/src/index.ts`: `brokerConfig` writes Mosquitto's three files: one listener on 8883 with TLS, `allow_anonymous false`, each board's password as Mosquitto 2's `$7$` hash (never the password), and topic rules: `pattern write site/lahore-wh1/dev/%u/reading` and `pattern read .../%u/cmd` for the boards, and for the gateway alone `read .../+/reading` and `write .../+/cmd`. `createGateway` hears the boards through the broker and the tags through the scanner (each tag's code checked with its enrolled key; an unknown tag asked about once, to Kamran, and nothing of it kept), reads the blast chiller through Lab 42's driver, and sends everything through its store to the twin, oldest first, in batches of up to 200, each signed with the gateway's own key. A command is sent at once or refused (expired, not enrolled, or refused by the broker); nothing stores one.
- `gateway/src/store.ts`: the store, one SQLite file (`node:sqlite`, built into Node 22.13 and later), written a minute at a time in one transaction. Readings are deleted only when the twin answers for them. With a size (Task 3), routine readings go oldest first, faults and alarms never; each drop is recorded, shown as runs by device (`dropped()`), and sent to the twin as gaps.
- `gateway/src/fleet.ts`: the fleet view's rows and its page. A device quiet for 10 minutes or more says so.
- `gateway/src/rollout.ts` and `gateway/rollout.yaml`: the staged plan of 45.3. Only boards of the image's own kind are in an update; a rollback stops it; a next stage needs its wait and a person.
- `device/cold-board/`: two slots and `boot.json` (`src/boot.rs`), the signature and trust check (`src/trust.rs`, ring, verify only), the health check on the first reading after an update (`src/health.rs`: the sensor possible and within 2 °C of the last reading before the update, the link, `rules::self_test`, the stop latch), and the budgets (`src/budgets.rs`, `budgets.yaml`, `npm run budgets`).
- `device/rules/src/selftest.rs`: the rules library's self-test, four short scenarios on the board's own limits.
- `twin/src/enrolment.ts` (Task 7): the twin's keys for the boards, revocation, and a replacement confirmed by Kamran. The kit's stand-in twin uses it; the real twin (`twin/src/site.ts`) doesn't yet.
- `RELEASE-1.3.2.md`: 45.5's checklist, the budgets and the release notes.

`NOTES.md` here is one learner's answers, for comparison.
