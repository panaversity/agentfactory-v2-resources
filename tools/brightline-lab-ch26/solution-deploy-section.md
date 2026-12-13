
## The long session (Chapter 26)

The month-end review is one long session. These are the parts that keep its rule true to the last invoice.

- **The review's check.** `npm run check:review -- <trace>` runs `checkReview()` from `src/hosted/check-triage.ts` on a run's events. It is plain code. Run it after every change to the session. The portal's morning check still runs on the weekday triage only: wiring the review's check into the portal is not done.
- **The rule's home.** The sentence "every invoice that a review calls a problem carries its own policy line" is in the worker's instructions since `prompts/ap-worker.v3.md`. After a new version, run `npm run agent:build`, then `npm run check:agent-config`, then apply the agent as the hosted worker's section says.
- **The progress file.** `/memories/month-end-progress.md` is `data/memory/<company>/<person>/month-end-progress.md` on the computer that runs the loop. git ignores `data/memory/`. The folder's owner is set in `sessions/month-end.config.json`. The hosted worker has no memory tool: its platform keeps its files.
- **The cut at the tool.** `find_vendor` takes an optional `fields` in the practice connector only. The staging connector in `servers/ap-ts/` and its Python twin are not changed yet, so the hosted worker still gets every field.
- **The clearing.** `clearing` in `sessions/month-end.config.json`: the last 3 tool uses are kept, and the memory tool's results are left out. Your own copy of the conversation is never cut. Each clearing invalidates the cached part of the request.
- **The summary.** By threshold, with the instructions in `prompts/month-end-summary.v1.md`, which end by forbidding tool calls. Its cost is under `usage.iterations`, and the loop adds it to the run's total. A summary on demand goes in a request of its own (`src/loop/compaction.ts`).
- **The subagent.** `vendor-lookup` runs only on the SDK worker (`npm run month-end:sdk -- --subagent`). The worker loads no settings files, so the subagent's own prompt carries its rules.
