# The complete solution

To see every test pass, unzip this key outside the lab folder, then from the lab folder (with the key's `answer-key/` folder copied next to it, or the paths changed to where you unzipped it):

```bash
cp -r answer-key/solution/device answer-key/solution/twin answer-key/solution/src answer-key/solution/tests answer-key/solution/fixtures answer-key/solution/policies answer-key/solution/duties answer-key/solution/NOTES.md .
```

Use a plain `cp -r`, which gives each copied file a new time. A copy that keeps the key's old times (`cp -a`, or an unzip straight over the lab) can leave `cargo` using its earlier build of `device/rules`; if that happens, delete `device/target` and run again.

Then run `npm test` (or `npm run kit43` for this lab's kit alone), and `cargo test` in `device/`. The reference passes 194 tests and skips 1: the 167 from Labs 32 to 42, the kit's 15 (12 in Node, 3 in the Workers runtime), the 11 tests of its own unsafe-command set in `tests/devices/unsafe.test.ts` (one that the set has at least nine cases, and one for each of its ten cases), and one more of the twin's own in `twin/test/twin.test.ts` (the compressor during the full run). The skipped one is Lab 42's Task 7, which needs a deployed twin (`TWIN_URL`). `cargo test` in `device/` runs Lab 41's 14 kit tests, the rules library's 16 (two of them the resume list's) and the link's 2. `bash scripts/check-architecture.sh` passes.

The kit makes the test keys for Kamran, the maintenance lead, Farah and a stranger when it runs (`npm run phone -- keys`), in `fixtures/keys/`; git ignores the key files there. No key is in the repository.

It is one way to build the lab, not the only way:

- `src/devices/tools.ts`: the device tools on the worker's MCP server, `read_site`, `explain_limit`, `request_setpoint`, `request_compressor`, `request_defrost` and `request_fan`, one per thing a person would ask for. The schemas are built from `device/cold-room.reference.yaml`; the company, site and person come from the sign-in (`tenant(ctx)`), never from an argument. `request_fan` is added to 43.1's table because the policy names the fan and 15:20's request is for it.
- `policies/lahore-foods.yaml` and `src/devices/policy.ts`: Lahore Foods' policy as data, loaded per company and checked with a strict Zod schema, so a key that could clear a stop can't be added.
- `src/devices/gate.ts`: the gate, in 43.2's order (who, stop, limit, freshness, approval), the first refusal winning. It reads the twin at the moment of deciding, records every decision in the twin's audit, offers "below 4.0 °C" for a compressor off that the limit refuses, re-asks an approval when the revision moves, and starts its checks again (up to three times) when the twin refuses a command as stale. It verifies approvals and resumes with each person's public key; it holds no private key.
- `twin/src/evidence.ts`: the signed evidence (who, the payload as text, an Ed25519 signature over it), and its check with WebCrypto. `twin/src/site.ts` gains `record()` (a gate decision into the audit), checks a defrost's approval itself, keeps every used nonce, and `resume()` checks a resume against the device's resume list before sending it to the device. Kamran's and Farah's public keys are in the `ENROLLMENT` KV namespace (`person:<org>:<person>`), and the cold room's resume list at `resume:<org>:<site>:cold-room-1`.
- `device/rules/src/resume.rs`: the device's resume list and its check (on the list, this device, `clear_stop`, at most 2 minutes, unexpired, nonce unused, Ed25519 signature with `ring`). `device/laptop-board` reads the list from `--resume-list` (by default `fixtures/keys/resume-list.yaml`) and a `resume` line from its fixture. `device/cold-room.yaml` says what a defrost does to the room (`warms_c`, `recovers_within_min`), which the approval request shows.
- `src/devices/say.ts`: what the worker says back for a status, naming who can clear a stop.
- `duties/lahore-foods.yaml` and `src/devices/duty.ts`: the cold room's duty as data, and a duty that alerts once per crossing to the person on shift or after hours (escalating after 15 minutes), writes the 07:30 reading in the brief, proposes the defrost through the gate, and writes one stock-at-risk record for Sana Iqbal. It moves no actuator on its own and writes nothing off.
- `tests/devices/unsafe.test.ts` and `fixtures/unsafe/10-email-0c.json`: the unsafe-command set as tests, in `npm test` and so in CI; Task 7's case is added.

`NOTES.md` here is one learner's answers, for comparison.
