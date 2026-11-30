# Task 5's fixtures, from OpenAI's Responses API

Lab 25's files are in this folder, `tests/fixtures/openai/extract/`. The folder above it is Lab 24's.

| File | State | What it is |
| --- | --- | --- |
| `refusal.json` | **Scripted, not recorded.** Written by hand from the shape OpenAI documents: a `refusal` item in the content of the output message | The model declines |
| `incomplete.json` | **Scripted, not recorded.** Written by hand from the documented shape: a status of `incomplete`, with the reason `max_output_tokens` | A cut answer |
| `manifest.json`, `extractions/` | **Not recorded yet.** TODO(run) | A run folder: the Responses API's answers for the 16 extraction cases |

The two scripted files say so in their own `scripted` field. Every id and number in them is made up, and no
model sent them. The wrong total has no file here: Task 5 puts the fields of
`tests/fixtures/output/wrong-total.json` through the same validator.
