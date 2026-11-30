# The summary that did not arrive

`empty-summary.json` is one response of the Messages API whose summary block has no content. It is for
Lab 26, Task 4, step 6.

**It is scripted, not recorded.** A summary cannot be made to fail on demand, so the file was written by
hand from the response shape the pinned SDK's types give (`BetaCompactionBlock`, whose `content` is null
"if compaction failed"). It says `"scripted": true` in its own first fields. No model wrote any part of it.
