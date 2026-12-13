# Lab 25, Task 5: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 25 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch25/build_lab25.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch25.md`.

**Your prediction, if it matched:** the validator. The prompt needed no change either, if it named no AI vendor.

**What good looks like:** the validator, the golden set and the labels have no diff. The gates gained one small mapping. Your notes name at least these differences. OpenAI reports a decline as a `refusal` item in the content, and a cut answer as a status of `incomplete`, where Claude reports both in the stop reason. In OpenAI's strict mode every field is required, and an empty field is a union with `null`. OpenAI's schema accepts `minimum` and `maximum`, so a range could stay in what is sent, and your code checks it all the same. The wrong total is stopped at the gate `values` on both AI vendors, because no schema checks the truth.

**The fixtures today.** In `tests/fixtures/openai/extract/`, `refusal.json` and `incomplete.json` are **scripted**: written by hand from the response shapes OpenAI documents, and each file says so. They are not recordings. The 16 answers are not recorded: TODO(run). The kit holds no test for this port yet, so step 1 runs Lab 24's `npm run test:promptfoo`, and you write the port's tests in step 4.

**Checks.**

1. `git diff` from before the port shows nothing for `src/extract/validate.ts`, `data/golden/cases.yaml` and `data/golden/labels.csv`. `prompts/extract-invoice.v3.md` has no diff either, because it names no AI vendor.
2. The schema is in `text.format`, with the type `json_schema` and `strict` on, built from the same full schema. Every field is required, and `poNumber` is a union with `null`.
3. The gates gained one mapping, and no second copy. A `refusal` item is `needs_review` at the gate `stop reason`, never parsed and never sent again. A status of `incomplete` with the reason `max_output_tokens` gets one more request with a higher limit, then `needs_review`.
4. The refusal test and the cut-answer test pass from the two scripted fixtures, with no key. The wrong total goes through the same `validate.ts` and stops at the gate `values`. TODO(run): from the recorded `wrong-total.json`.
5. The agent said the count before it sent anything. TODO(run): the count, and the table of the 16 cases on both vendors. The count depends on how the invoice's text reaches the model: 32 requests when `get_invoice` is ported as a function, and 16 when the text is in the user's message. TODO(editor): the page does not say which. The reference build ports `get_invoice` as a strict function.
6. `ports/ch25.md` names the three differences: where a decline and a cut answer are reported, required fields with a union with `null`, and ranges accepted in the schema that is sent.
7. The finish: `README.md` and `docs/deploy.md` name the gates and the count by gate. Both reviews ran, and each finding is fixed or answered. You merged. The tag `ch25` passes every test that needs no key, from a clean clone.

**Never a deduction:** skipping the open-weight part, skipping the live step, keeping the ranges in what is sent to OpenAI or stripping them, and either way of handing the invoice's text to the model, as long as your notes say which and why.
