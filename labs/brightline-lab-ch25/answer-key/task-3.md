# Lab 25, Task 3: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 25 has been run yet, with an agent or with a model: no answer is recorded, so every figure a run supplies is blank here and marked TODO(run). The figures that are here were recomputed from the kit's own `data/` by `tools/brightline-lab-ch25/build_lab25.py`. If your run differs from this key, your run is the evidence: record what you saw in `ports/ch25.md`.

**Your prediction, if it matched:** the API refuses the request.

**What good looks like:** this morning's answer for INV-8340 holds "Net 30 days", and the check refused it, with no retry. The request with ranges comes back as a 400 error, because the API rejects a schema that holds `minimum`. In the new request, the rules are in the system prompt and the task is in the user turn. The invoice's text is one JSON string in the result of `get_invoice`. An answer with no `get_invoice` call before it ends at `needs_review`, with the gate `stop reason`. With the stripped schema, INV-8340's terms come back as "Net 30" and the case passes. The suite passes 42 of 42. Every test of `validate.ts` passes in both languages. For "other", the API accepts the answer, because the shape is right. The value check stops it, and it goes to `needs_review`.

**Checks.**

1. The golden set has 42 cases: 26 questions and 16 extractions. The new case reads INV-8340, and its row in the labels file has Ana's values from `data/invoices/new/README.md`: V001, 2027-04-16, Net 30, no purchase order, a subtotal of $2,480.00 (248000), tax of $186.00 (18600) and a total of $2,666.00 (266600). You typed both changes. TODO(editor): the date, the amounts, the missing purchase order and the layout are proposals (the facts file, O25.1).
2. This morning's answer. TODO(run): `tests/fixtures/extract/inv-8340-morning.json` is not recorded yet. When it is, its terms must be "Net 30 days", and the replay must show one model call, a refusal by Lab 24's check, and no second call. The invoice does print "Terms: Net 30 days".
3. The request with the full schema, ranges included, is one request. TODO(run): its status code and the error's text. Anthropic's guide says the API returns a 400 for a schema that holds `minimum`.
4. `schemas/invoice-extraction.schema.json` has the eight fields, all required. `terms` is an enum of Net 15, Net 30, Net 45, Net 60, Due on receipt and other. `poNumber` may be null. The object refuses any other field. The ranges are still in this file.
5. Nothing that `src/extract/api-schema.ts` builds holds `minimum`, `maximum`, `multipleOf`, `minLength` or `maxLength`. Its test fails when you put one back.
6. The request, part by part: the rules are in the system prompt, and the task, which names the invoice by its number only, is in the user turn. No word of the invoice is in the first request. The invoice's text is in the result of `get_invoice`, as one JSON string. The tool is strict, and tool choice is `auto`.
7. An answer with no `get_invoice` call before it ends at `needs_review`, with the gate `stop reason` and a reason in plain words. A test proves it.
8. The schema is sent in `output_config.format`, with the type `json_schema`. `prompts/extract-invoice.v3.md` no longer asks for JSON. It still says what each field holds, to write `null` when the invoice does not carry a value, and to choose "other" when the terms are not one of the five.
9. `src/extract/validate.ts` makes five checks, in this order: each stripped range, the total, the vendor, the purchase order when one is named, and terms that are not "other". There is a test for each, and a null purchase order passes. The same tests pass in Python.
10. The agent said the count before it sent anything: 32 requests, two for each of the 16 extraction cases. TODO(run): INV-8340's row, with terms of "Net 30", and the total, 42 of 42.

**Check before you approve, what you should have found:** the API accepts an answer of "other", because the enum allows it. The lines of `validate.ts` that handle it are the fifth check: it returns `needs_review`, with the gate `values`. The test feeds it an answer whose every other value is right, and the due-date code never sees it.

**Never a deduction:** skipping the live steps, a different name for the tool's one input, a package that checks the schema where the reference build checks it in its own code, and a different wording of version 3, as long as it says the three things in check 8.
