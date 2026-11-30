
### What Lab 26 added

| Path | What |
| --- | --- |
| `src/hosted/check-triage.ts` | `checkReview()`: the review's check, beside the morning triage's. Plain code. It fails an open invoice with no entry, a problem with no `(file.md:N)`, and a line `search_policy` did not return in the run |
| `scripts/check-review.ts` | `npm run check:review -- <trace>`: the check on a run, with the turn each invoice was decided at. `--review <file>` checks a review a coding agent wrote from the kit's tool results |
| `tests/fixtures/review/` | Three fixtures made from the lab's data, by script |
| `prompts/ap-worker.v3.md`, `v4.md` | The worker's instructions: `v3` adds "every invoice that a review calls a problem carries its own policy line", and `v4` adds the progress file's two lines. `agents/ap-worker.md` is built from `v4` |
| `src/loop/memory.ts` | The memory tool's handler. `/memories` is `data/memory/<company>/<person>/`, and a path outside it is refused |
| `py/brightline_ap/practice_connector.py`, `tools/ap-tools.json` | `find_vendor` takes an optional `fields`. With none, it answers as before |
| `sessions/month-end.config.json` | The session's settings now hold the memory folder's owner, the clearing, the summary's instructions and what follows a summary |
| `sessions/month-end.task-4.config.json` | Task 4's copy: no clearing, and `find_vendor` sent with no `fields`, so the AP notes reach the summary's trigger again |
| `prompts/month-end-summary.v1.md` | The summary's instructions |
| `src/loop/compaction.ts` | One summary on demand, in a request of its own, and the swap in your own copy |
| `src/sdk/vendor-lookup.ts`, `src/sdk/month-end.ts`, `prompts/ap-worker.subagent.md` | The month-end review on the SDK worker, and the `vendor-lookup` subagent, whose own prompt carries its rules |

`npm run test:session` runs this lab's tests: the session and its trace, the review's check, the memory handler, the summaries and the clearing, and the cut at the tool. `npm run test:sdk` now runs the subagent's tests too.

**Not run live.** No session of this lab has been run with a model. The trigger of the clearing and its minimum to clear, in `sessions/month-end.config.json` (8,000 and 2,000), are proposals until a run sets them.
