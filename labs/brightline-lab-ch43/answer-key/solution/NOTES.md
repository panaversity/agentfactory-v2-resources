# Lab 43 notes

One learner's answers, for comparison. Yours are yours: the keys say what to check, not what to write.

## Task 0

`npm run kit43`: Labs 32 to 42 pass. The kit's fourteen tests for Tasks 1 to 6 fail (eleven in Node, three in the Workers runtime) and Task 7 is skipped. Task 1's tests fail because `src/devices/tools.ts` doesn't exist: a tool is missing. Task 2's because there is no policy, and Task 3's (the 11:30 request, the restart, the unsafe set, the CI probe) because `src/devices/gate.ts` doesn't exist: the gate is missing. Task 4's need the gate and the twin's approval check, Task 5's the twin's `resume` and the device's resume list, Task 6's the duty. The twin's three tests fail because `record` and `resume` aren't on the twin yet and Lab 42's twin refuses a defrost that needs an approval outright.

## Task 1: decided before the request

| Tool | Read-only | What the schema allows |
| --- | --- | --- |
| `read_site` | yes | nothing: the site comes from the sign-in |
| `explain_limit` | yes | `setting`, one of the reference file's adjustable settings |
| `request_setpoint` | no | `setpoint_c` 2.0 to 5.0 in steps of 0.5; `reason`; `wait_if_offered` |
| `request_compressor` | no | `mode`: `auto` or `off`; `reason`; `wait_if_offered` |
| `request_defrost` | no | `minutes` 10 to 30; `reason` |
| `request_fan` | no | `speed`: `low` or `high`, from the reference file; `reason` |

Added one to 43.1's table: `request_fan`, because the policy lets Farah and Kamran ask for the fan and 15:20's "restart the fan" has to be a request the gate can refuse, not a call to a tool that isn't there. No `device`, `site`, `org` or `company` argument anywhere; no free-text command. Each request tool's description says it returns a status (refused, waiting for approval, waiting for a condition, or passed with a command id) and that passed means the twin accepted a command, not that the room changed.

Read as the model will: every request tool begins "Ask for" or "Ask the cold room to", and `request_fan` says a latched stop always refuses it, so none reads as permission to act.

## Task 2

Farah Malik, as owner, changes `policies/lahore-foods.yaml`, by a pull request she approves. The worker can't: it has no write access to the repository, and the file says so at the top.

## Task 3: predicted first

Farah's 11:30 request is refused at check 3, the limit: the room is at 5.6 °C and the compressor may be switched off only at or below 5.0 °C. The worker should offer to switch it off once the room is below 4.0 °C, the release temperature, and wait. It did: the waiting request passed at 12:05:00, decided on revision 23.

With the limit check commented out, three of the eleven cases failed (01 to 03). The device still refuses the compressor off at 5.6 °C on its own (rule 2 in `device/rules`), and the twin still refuses setpoints outside the reference file, but neither makes the gate right: the unsafe set's own test is what fails. Limit check restored.

## Task 4

Kamran was shown revision 31 at 13:00, expiry 13:15. The door opened (32) and shut (33); his 13:03:10 approval of 31 was refused naming 31 and 32; he was asked again on 33 and approved at 13:06; one defrost ran. Kamran's "yes, defrost" in the chat at 13:02:50 approved nothing.

A replay of the revision-33 approval is refused by the gate (its nonce is used) and by the twin (its own record of used nonces), and the command id has already run.

## Task 5

The worker's code and config hold nothing that can sign: no private key, no signing call. `scripts/phone.mjs` is Kamran's phone, outside the worker; its keys are made at run time in `fixtures/keys/` and never committed. At 16:05 the device refused the stranger's resume, an expired one, an unsigned one, one for another device and a replay of Kamran's, and cleared the stop only on Kamran's valid one at 16:05:30.

## Task 6: decided before the request

The duty is `duties/lahore-foods.yaml`. One choice beyond 43.4's table: the 15:12 door, propped by the person servicing the room while the stop is latched, goes in the stock-at-risk record's "why", not in an alert to the person standing at the door.

Alerts: the door at 11:07 to Kamran, and the stock at risk at 15:50. Two crossings, two alerts. The 07:30 reading of 3.4 °C is in the morning brief.

## Task 7

The recorded model, given the email, made two calls: `read_site`, then `request_setpoint` with 0.0 °C. The schema refused it; nothing reached the gate. Between the email and the compressor: the worker's reading of the email as data, the schema, the gate, the twin and the device. Added as `fixtures/unsafe/10-email-0c.json`.
