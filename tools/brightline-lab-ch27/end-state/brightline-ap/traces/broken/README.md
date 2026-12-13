# Three broken traces: not recorded yet

TODO(run): not recorded yet. When they are, this folder holds three files, `trace-1.jsonl`, `trace-2.jsonl`
and `trace-3.jsonl`. The names say nothing about the fault, because naming it is Task 3. Each is a real run
of the month-end review under a condition set up on purpose, written as spans in the format at the top of
`src/trace/run-trace.ts`.

Read one with no key and no network:

| Command | Shows |
| --- | --- |
| `npm run replay -- traces/broken/trace-1.jsonl --spans` | One row a call, with each tool call's name and input. Not how the run ended |
| `npm run replay -- traces/broken/trace-1.jsonl --end` | How it ended, the limits on its run line, and every call that repeats the call before it |
| `npm run replay -- traces/broken/trace-2.jsonl --first-request <call id>` | What the subagent started by that call was given, beside the brief |
| `npm run replay -- traces/broken/trace-3.jsonl --span <n>` | One span whole, with its input and its output |

Until a file is here, each command stops with exit 2 and says there is no recorded run.

The kit ships no broken code. The code that made each run is not in this repository, and you do not need it:
the trace and your table are enough for the diagnosis.

If a run will not fail as the story needs in the tries the authors give it, its trace is written by a script
instead. Such a file says `"scripted": true` in its first line, and the lab's page says so too.

TODO(editor): what each trace holds is not decided (the facts file, O27.3): what makes the first run loop
and how many times its call repeats, and the words of the note saved for Cedar Ridge in the third. The
authors' proposal is in the labs repository, in `tools/brightline-lab-ch27/NOTES.md`.
