# Recording Lab 26's runs

Nothing is recorded yet. This folder says how each recording will be made, once an `ANTHROPIC_API_KEY` is in the environment and the editor has said yes. No try has been made, so nothing is scripted under decision E10.

Never write a recording by hand. A file that must be scripted says `"scripted": true` and "SCRIPTED, NOT RECORDED" in its own first lines, as the two the kit ships do. `build_lab26.py check` fails on a trace that says neither.

All commands run in the end state, `../end-state/brightline-ap`, with `npm run connector:month-end` running and the key in `.secrets/anthropic.env`. Fill `prices` in `sessions/month-end.config.json` from the pricing page first, with the date. Each command sends nothing without `--yes`. Each run has a $1.00 budget. No cost is known yet: TODO(run).

| # | Recording | Goes to | Command | Tries |
| --- | --- | --- | --- | --- |
| 1 | Friday's drift run, at the tag `lab26-start`. It must lose the rule after the summary by itself | `traces/month-end-drift.jsonl`, in the kit | In the kit: `npm run month-end -- --out traces/month-end-drift.jsonl --yes`, then `npm run check:review -- traces/month-end-drift.jsonl` from the end state | Up to 3 |
| 2 | Task 2: the rule and the progress file, the trigger as on Friday | The keys and `ports/ch26.md` | `npm run month-end -- --out traces/task-2.jsonl --yes`, with a config copy that turns clearing off and `fields` off | 1 |
| 3 | Task 3: after the cut at the tool | The same | The same, with the `fields` instructions on | 1 |
| 4 | Task 3: one request with both the clearing and the summary by threshold, for its status code | Task 3's key, check 7 | Not built as a command: the first request of run 5 carries both | 1 request |
| 5 | Task 3: with clearing on | The keys | `npm run month-end -- --out traces/task-3-clearing.jsonl --yes` | 1 |
| 6 | Task 4: with the summary's instructions, for `usage.iterations` | The keys | `npm run month-end -- --config sessions/month-end.task-4.config.json --out traces/task-4.jsonl --yes`. That copy names `prompts/month-end-summary.v1.md`, leaves the clearing out and sends `find_vendor` with no `fields`, so the AP notes reach the 50,000 trigger (about turn 40 by `size`) | 1 |
| 7 | Task 4, step 4: two short runs from the same turn | Task 4's key, check 4 | First `sessions/month-end.task-4.config.json` as shipped (`after_summary: "send_progress_file"`), then a copy of it with `after_summary: "none"` and instructions that tell the worker to view the progress file after a summary | 2 |
| 8 | Task 4: one summary on demand | Task 4's key, check 5 | `summarizeNow()` in `src/loop/compaction.ts`. No script calls it yet | 1 request |
| 9 | Task 5: the baseline, the run with `vendor-lookup`, one short run with project settings on | Task 5's key. The second is also Lab 27's `traces/month-end-pass.jsonl` | `npm run month-end:sdk -- --yes`, then with `--subagent`, then with `--subagent --project-settings` | 3 |
| 10 | Task 6: two Codex and two OpenCode sessions, each compacted by hand halfway | `ports/ch26.md` | By hand, from `sessions/month-end.md` | 4 sessions |
| 11 | A hosted session long enough to be compacted | `traces/hosted-month-end-events.jsonl` | Needs Lab 23 live. Until then the file is scripted (E9) | |

Rows 6 and 7 use `sessions/month-end.task-4.config.json`, which the reference build ships. Rows 2 and 3, and row 7's second run, need config copies that it does not ship: write each beside `sessions/month-end.config.json` and pass it with `--config`.

After the recordings:

1. Read run 1 with `npm run replay` and the review check. If the rule is not lost in three tries, write the trace with `python3 -I ../../build_lab26.py scripted-drift <file>`, which marks it scripted, and tell the editor, so the page can say so (E10).
2. Replace every TODO(run) in the keys and in `ports/ch26.md` with the recorded number.
3. Settle `NOTES.md`, "Not settled", 1 and 7, from what the runs show.
4. Change `verify-tags.sh` and `build_lab26.py check` to expect the recordings.
