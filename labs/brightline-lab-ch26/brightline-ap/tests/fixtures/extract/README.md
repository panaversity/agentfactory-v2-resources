# The extraction's recordings for Lab 25: not recorded yet

TODO(run): nothing in this folder is recorded. No run has been made, because a run needs an API key and none
was used to build this kit. Nothing here is scripted or written by hand.

| Path | Will hold | Task |
| --- | --- | --- |
| `inv-8340-morning.json` | This morning's answer for INV-8340, on the first prompt (`prompts/extract-invoice.v1.md`), as one extraction record: `invoice`, `request`, `reply`, `stop_reason`, `usage`. The story needs its terms to be "Net 30 days", which Lab 24's check refuses | Task 3, step 1 |
| `v2/` | A run folder: the 15 extraction answers on the revised prompt, one request each | Task 2, step 1, with no key |
| `v3/` | A run folder: the 16 extraction cases under the schema the API holds. Each is a two-request exchange, kept as `responses`: the response that asks for `get_invoice`, then the answer | Task 3, step 8, with no key |

A run folder has the shape `tests/fixtures/eval/README.md` gives. In `v3/`, an extraction's file holds
`responses` (every response of the exchange, in order, exactly as each came back) in place of `reply`.
The suite reads both forms, and sends both through the same checks as a live answer.

If the recorded morning answer does not hold "Net 30 days" after five tries, the fixture will be scripted,
the file will say so in its own `scripted` field, and the lab's page will say so.
