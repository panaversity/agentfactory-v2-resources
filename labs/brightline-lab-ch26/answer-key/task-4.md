# Lab 26, Task 4: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 26 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own data by `tools/brightline-lab-ch26/build_lab26.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch26.md`.

**Your prediction, if it matched:** no. The summary is an extra step that is billed, and the top-level counts leave it out.

**What good looks like:** your instructions name what to retain and end by forbidding tool calls, because a summary can fail to arrive when the model calls a tool instead. The new summary holds each item you named. Its cost appears under `usage.iterations`, and you added it to the run's total. Your notes say which of step 4's two runs had the file's text in the window after the summary, and you kept that one. The memory tool's page promises a look at the memory folder only "before starting a task". The summary on demand came back in a request with no clearing, since one request cannot carry both. In the hosted session's events, a compaction is an event of the type `agent.thread_context_compacted`. Both swap tests pass, and so does the test for the missing summary. The check passes.

**Today.** Steps 1, 3, 4, 5 and 8 need a live run. Steps 2 and 6 need none. Step 7 reads `traces/hosted-month-end-events.jsonl`, which is **scripted, not recorded**: its first line says so, and it is there for the event types only. `tests/fixtures/compaction/empty-summary.json` is **scripted** too, written by hand from the response shape of the pinned SDK's types.

**Checks.**

1. `prompts/month-end-summary.v1.md` holds only what you named, one item at a time, and ends by telling the model not to call tools. The request, word for word, is one of the items.
2. The new summary holds each item you named. Its text: TODO(run).
3. The summary's cost is under `usage.iterations`, in the entry of the type `compaction`. The top-level `input_tokens` and `output_tokens` leave it out. Your loop added it to the run's total. The numbers: TODO(run).
4. Step 4's two runs started from the same turn. Your notes say which one had the progress file's text in the window in the first three turns after the summary, and you kept that one. Which one: TODO(run). The memory tool's page promises a look at the memory folder only "before starting a task".
5. The summary on demand went in a request of its own, with the beta header `compact-2026-09-04` and no context editing. Your code read `stop_reason` first, and looked for the block only when it was `compaction`. TODO(run): the request's result.
6. After it, your own copy starts with the block, exactly as it came, with its `encrypted_content` and `signature`, in place of the messages it summarizes. Nothing else changed.
7. Two tests fail if a later request leaves the block out, or keeps the summarized messages after it. Both pass.
8. A third test, from the fixture in `tests/fixtures/compaction/`, passes: the loop records that the summary did not arrive, keeps your own copy as it was, and carries on.
9. In the hosted session's events, a compaction is an event of the type `agent.thread_context_compacted`. The kit's file holds one, and it is scripted: a recorded hosted session's events are TODO(run).
10. The check passes on step 3's run. `ports/ch26.md` has tokens by part, the cost with the summary's own cost shown apart, and the answer to step 4. All TODO(run).

**If no summary arrives in step 3.** After Task 3's cut at the tool the session is too small to reach the 50,000 trigger (see Task 3's key), so step 3's copy of the configuration leaves the clearing out and sends each `find_vendor` call with no `fields`. The long AP notes then fill the window to the trigger, at about turn 40 by the kit's estimate. If no summary arrives, check that copy first: a `fields` in a `find_vendor` call, or a clearing in the request, keeps the window small. The reference build's copy is `sessions/month-end.task-4.config.json`. Record what you saw in `ports/ch26.md`.

**Never a deduction:** more items in the summary's instructions than the reference build has, a different way to mark a missing summary in the trace, and keeping either of step 4's two ways, as long as your notes show the run that decided it.
