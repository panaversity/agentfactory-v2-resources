# Traces

| File | Holds | Today |
| --- | --- | --- |
| `month-end-drift.jsonl` | Friday's run: the month-end review of April 30, 2027, on your own loop, with every request, tool call, tool result, usage field and the summary | **Not recorded yet, and not here.** `npm run replay -- traces/month-end-drift.jsonl` stops with exit 2 and says so |
| `hosted-month-end-events.jsonl` | A hosted session's events, for Lab 26, Task 4, step 7 | **Scripted, not recorded.** Its first line says so |
| `failure-modes/` | Lab 24's six traces | See its own `README.md` |

**Friday's run is not recorded.** This kit was built with no API key. The run must lose Dave's "for each" by
itself, after a summary, and only a live run can show that. It will be recorded in up to three tries. If no
try loses the rule, the file will be written by a script from the lab's data, its first line will say
`"scripted": true`, and the lab's page will say so too. Until one or the other is here, the setup step's
replay and Tasks 1 and 2's readings of Friday's run have nothing to read.

**The hosted events are scripted.** No hosted worker has run a session long enough to be compacted. The
file was written by a script from the lab's data, in the event shapes of the pinned SDK's types, with one
event of the type `agent.thread_context_compacted`. Its first line is a notice of the type
`kit.scripted_notice`, which no platform sends. Read the file for the event types and nothing else: no
count, time or wording in it came from a run.

The format of a trace of your own loop is at the top of `src/loop/session-trace.ts`. A trace you make with
`npm run month-end` goes to `traces/month-end-live.jsonl` unless you name another file.
