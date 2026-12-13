# Lab 25, Task 4: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 25 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch25/build_lab25.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch25.md`.

**Your prediction, if it matched:** no. Anthropic's guide says to treat any answer that stopped at the token limit as failed, even if its text holds valid JSON.

**What good looks like:** three tests pass in each language, and none reaches the due-date code. The refusal is stopped before any parse, and it is sent once only, because a decline is never retried unchanged (21.3). The cut answer is sent once more with a higher limit, then handed to Ana. A stop of `model_context_window_exceeded` is treated as cut too, as Anthropic's guide says. But it is not sent again, because a higher output limit does not make the window larger. The wrong total passes the first two gates, since its shape is right, and the third gate stops it. The report's count by gate shows every invoice in exactly one row: passed, or the first gate that stopped it.

**The three fixtures today.** `refusal.json` is **scripted**: a decline cannot be asked for on demand, so it was written by hand from the response shape Anthropic documents, and the file says so. It is not a recording. `max-tokens.json` and `wrong-total.json` hold no response yet: TODO(run). Until they are recorded, only the refusal test can pass from its fixture. Test the other two gates on responses your test builds itself, and say so in `ports/ch25.md`.

**Checks.**

1. In `src/extract/gates.ts`, the line that reads the stop reason comes before any line that parses. No path reaches the due-date code except through it.
2. `refusal`: `needs_review`, with the gate `stop reason`. The content is never parsed, and the test counts one request, no second one.
3. `tool_use`: the code runs `get_invoice`, returns its result and calls again. It is not an answer. A model that only ever asks for the tool does not loop.
4. `max_tokens`: exactly one more request, with a higher token limit, even when the cut text parses. A second cut answer is `needs_review`, with the gate `stop reason`. TODO(run): the test from `max-tokens.json`.
5. `model_context_window_exceeded`: `needs_review`, and nothing is sent again. Any other stop reason: `needs_review`.
6. The second gate matches an enum value ignoring upper and lower case, passes on the list's own spelling, and checks the full schema without its ranges. Text with no JSON value in it stops here, with the gate `schema`.
7. The third gate sends a wrong total back at most twice, then returns `needs_review`, with the gate `values` and a reason that names the total. It never sends back terms of "other". TODO(run): the test from `wrong-total.json`. That fixture is made from Lab 24's recorded red answer for `x14`: 85581, where 85581 + 6419 is 92000.
8. Every test asserts that the due-date code was never called.
9. The morning report has a count by gate: passed, and one row for each gate, with each stopped invoice's reason. Each invoice is in one row only, at the first gate that stopped it. TODO(run), TODO(editor): the counts for Monday, April 19, 2027 are open (the facts file, O25.4). No number is given here.
10. The suite from recorded answers: TODO(run). It must still show 42 of 42. The same tests pass in Python.

**Check before you approve, what you should have found:** the line to delete is the one that returns `needs_review` when the stop reason is `refusal`. Without it, the empty content goes on to the parser. Nothing in `gates.ts` parses before the stop reason is read.

**Never a deduction:** a different number for the higher limit, a different layout of the report, more tests than the three, and tests of the two unrecorded fixtures written against responses the test builds, as long as they say so.
