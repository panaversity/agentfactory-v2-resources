# Lab 26, Task 3: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 26 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own data by `tools/brightline-lab-ch26/build_lab26.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch26.md`.

**Your prediction, if it matched:** yes. The API clears what the model sees, and "Your client application maintains the full, unmodified conversation history."

**What good looks like:** the review used the vendor's terms, and not the bank digits or the AP team's note. After the cut at the tool, the tool results part is smaller on every turn, and the check passes. With clearing on, each cleared result is replaced by placeholder text that tells the model it was removed. Your own copy has the same length before and after. The check still passes. One request carries both the clearing and the summary by threshold. The cleared invoice's line in the progress file still holds the value the decision was made on. The cache read tokens fall on the request after each clearing, because a clearing invalidates the cached part of the request.

**Today.** Every step but 2 needs a live run, and step 1 reads Friday's run, which is **not recorded yet**. You can do step 2, and write the clearing setting of step 4, with no run. The practice connector is the connector in this lab: the cut is made in `py/brightline_ap/practice_connector.py` and `tools/ap-tools.json`.

**Checks.**

1. In a `find_vendor` result the review used `terms`. It did not use `bank_account_last4` or `note`. One result's tokens: TODO(run). By the kit's estimate one result is about 3,100 tokens, nearly all of it the note.
2. The change is the smallest that works: one optional input that lists fields, with today's result as the default. It is not a new tool, because the worker has four tools (17.2). TODO(editor): the facts file leaves the design open (row 26.10); the lead's default is the optional argument.
3. A test proves that a caller who asks for nothing special gets what it got before, byte for byte. A caller that does not know the new input gets the same.
4. After the cut at the tool, the tool results part is smaller on every turn, and the check passes. The numbers: TODO(run).
5. The clearing is the edit `clear_tool_uses_20250919`, with the beta header `context-management-2025-06-27`. It keeps the last 3 tool uses. Its `exclude_tools` names the memory tool, so that tool's results are never cleared.
6. The trigger is low enough to clear at least once in this run, so it is below the session's size after the cut, about 14,000 tokens by the kit's estimate, and a minimum number of tokens to clear is set. The reference build's values are 8,000 and 2,000. Your run's: TODO(run). The agent told you that each clearing invalidates the cached part of the request, before you approved.
7. One request carried both the clearing and the summary by threshold, and its status code was 200. TODO(run).
8. Nothing deletes from your own copy of the conversation. Its length before and after the first clearing is the same, apart from the two messages every turn adds. The model saw placeholder text in place of a cleared result. The placeholder's words: TODO(run).
9. The check passes after the clearing. One invoice whose `find_vendor` result was cleared still has its line in the progress file, with the value the decision was made on.
10. The cache read tokens fall on the request after each clearing. The three-run table is in `ports/ch26.md`: Task 2's run, after the cut at the tool, and after clearing. Every number in it: TODO(run).

**No summary after the cut, as the page says.** With the notes cut at the tool, the kit's estimate of the whole session is about 14,000 input tokens. That is far below 50,000, the lowest trigger a summary by threshold takes, so no summary arrives in this task's runs. That is expected, and not a fault. Task 4 deals with it: its live runs send `find_vendor` with every field and leave the clearing off.

**Never a deduction:** a different name for the new input, a different trigger or minimum as long as a clearing happened and you approved the values, and a cut made in the staging connector too.
