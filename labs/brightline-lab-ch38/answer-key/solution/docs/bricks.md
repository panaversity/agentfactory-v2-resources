# The bricks

What in this worker belongs to Brightline, and what belongs to a vendor. Written in Task 1 from the learner's answers.

| Item | Where it was | Company or vendor | What we did |
| --- | --- | --- | --- |
| Pi Durable, Pi's model layer and the `agents` harness | `src/worker.ts`, lines 4 to 7 | Vendor | Moved into `src/runtime/pi/` with the conversation object (Task 3) |
| Pi's approval signal | `src/approvals.ts`, lines 2 and 3 | Vendor | Moved to `src/runtime/pi/signals.ts`; the tools receive it |
| The recorded model | `src/recorded.ts` | Vendor (Pi's model layer) | Moved to `src/runtime/pi/` |
| The tools' schemas | `src/tools/index.ts`, `src/tools/recon-tools.ts` | Company logic, vendor schemas | Schemas rewritten in Zod; Pi converts them |
| "Never post an invoice over $1,500" | Lahore Foods' prompt, `src/worker.ts` line 119 | Company rule, in the wrong place | New role contract `ap-rc-5-lahore` with the limit; the prompt no longer says it |
| `lookup_invoice`, second copy | `scripts/lookup.mjs` | Company tool, defined twice | Deleted; the registry is the only definition |

Only the runtime adapter should know which vendor runs the worker. Everything else, the rules, the tools, the records, the memory and the tests, is Brightline's.
