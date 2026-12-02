# Task 4's three fixtures

Each file is one saved response from the Messages API, for a test of one gate. Each says in its own first
fields whether it is `recorded` (a real response, exactly as it came back) or `scripted` (written by hand).
The response itself is under `response`.

| File | State | What it is |
| --- | --- | --- |
| `refusal.json` | **Scripted, not recorded.** A decline cannot be asked for on demand, so this one was written by hand from the response shape Anthropic documents: status 200, a stop reason of `refusal`, and no content | A response in which the model declines |
| `max-tokens.json` | **Not recorded yet.** TODO(run). `response` is null | A response cut at the token limit, whose text still parses as whole JSON with every field |
| `wrong-total.json` | **Not recorded yet.** TODO(run). `response` is null | A response that is valid against the schema, with a total equal to its subtotal |

Until the two recordings are in, a test that needs one of them has no fixture to read. Write the test, and
give the gate a response of your own inside the test to see it work. A response you write in a test is a
test's input. Never save one here as if a model had sent it.

TODO(editor): if a recording does not come out as the story needs, in the tries the plan allows, its file is
scripted and says so, as `refusal.json` does.
