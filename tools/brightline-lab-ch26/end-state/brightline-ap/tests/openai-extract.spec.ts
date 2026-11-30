// The OpenAI port (Lab 25, Task 5). No model, no network, no key.
//
// refusal.json and incomplete.json in tests/fixtures/openai/extract/ are scripted from the shapes OpenAI
// documents, and say so. The 16 recorded answers are not there yet: TODO(run).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { asGateResponse, extractInvoiceOnOpenAI, responsesRequest, type ResponsesItem, type ResponsesRequest, type ResponsesResponse } from "../ports/openai/extract/extract.ts";
import { loadRun, NotRecorded } from "../src/eval/run.ts";
import { rangeRulesIn } from "../src/extract/api-schema.ts";
import { extractionRequest, MAX_TOKENS } from "../src/extract/extract-invoice.ts";
import { HIGHER_LIMIT_FACTOR } from "../src/extract/gates.ts";
import type { JsonSchema } from "../src/extract/json-schema.ts";
import { validate } from "../src/extract/validate.ts";
import { checks, depsFor, fixture, GOOD } from "./extract-helpers.ts";

const DIR = "tests/fixtures/openai/extract";
const scripted = (name: string) => JSON.parse(readFileSync(`${DIR}/${name}`, "utf8")) as { scripted: boolean; response: ResponsesResponse };
const call = (ref: string): ResponsesResponse => ({ status: "completed", output: [{ type: "function_call", call_id: "call_test_1", name: "get_invoice", arguments: JSON.stringify({ invoice_number: ref }) }] });
const text = (value: unknown): ResponsesResponse => ({ status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(value) }] }] });
function plays(...responses: ResponsesResponse[]) {
  const requests: ResponsesRequest[] = [];
  return { requests, openai: { responses: { create: async (r: ResponsesRequest) => { requests.push(r); return responses[Math.min(requests.length, responses.length) - 1]; } } } };
}
const run = async (ref: string, ...responses: ResponsesResponse[]) => {
  const { deps, dueDateCalls } = depsFor(ref);
  const { openai, requests } = plays(...responses);
  return { ...(await extractInvoiceOnOpenAI(openai, "the rules", "a-model", deps)), sent: requests, dueDateCalls };
};

describe("the request (step 2)", () => {
  const sent = responsesRequest(extractionRequest("INV-8340", "the rules", "a-model", checks.schema), checks.schema);
  const schema = sent.text.format.schema;
  it("puts the schema in text.format, with the type json_schema and strict on, built from the same full schema", () => {
    expect(sent.text.format).toMatchObject({ type: "json_schema", strict: true });
    expect(schema.additionalProperties).toBe(false);
  });
  it("requires every field, and writes the one that may be empty as a union with null", () => {
    expect(schema.required).toEqual(Object.keys(schema.properties as object));
    expect((schema.properties as Record<string, JsonSchema>).poNumber.type).toEqual(["string", "null"]);
  });
  it("keeps the number ranges in what is sent, which Claude's API would refuse", () => {
    expect(rangeRulesIn(schema)).toHaveLength(3);
  });
  it("sends the rules as instructions, the task as the user's input, and get_invoice as a strict function", () => {
    expect(sent.instructions).toBe("the rules");
    expect(sent.input).toEqual([{ role: "user", content: "Extract the fields of invoice INV-8340. Call get_invoice to read it." }]);
    expect(sent.tools).toMatchObject([{ type: "function", name: "get_invoice", strict: true }]);
    expect([sent.tool_choice, sent.store]).toEqual(["auto", false]);
  });
});

describe("OpenAI's answer, mapped onto the same three gates (steps 3 and 4)", () => {
  it("refusal.json: a refusal item is a decline. needs_review at the gate stop reason, never parsed, never sent again", async () => {
    const f = scripted("refusal.json");
    expect(f.scripted).toBe(true);
    expect(asGateResponse(f.response)).toMatchObject({ stop_reason: "refusal", content: [] });
    const r = await run("INV-8340", f.response);
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect(r.sent).toHaveLength(1);
    expect(r.dueDateCalls).toEqual([]);
  });
  it("incomplete.json: a cut answer whose text parses. One more request with a higher limit, then needs_review", async () => {
    const f = scripted("incomplete.json");
    expect(f.scripted).toBe(true);
    expect(asGateResponse(f.response).stop_reason).toBe("max_tokens");
    expect(JSON.parse(asGateResponse(f.response).content[0].text!)).toMatchObject({ number: "INV-8340", terms: "Net 30" }); // it parses, and is still failed
    const r = await run("INV-8340", f.response); // the second request is answered with the same cut answer
    expect(r.sent.map((s) => s.max_output_tokens)).toEqual([MAX_TOKENS, MAX_TOKENS * HIGHER_LIMIT_FACTOR]);
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect(r.dueDateCalls).toEqual([]);
  });
  it("everything else goes to the schema gate and then to validate.ts, unchanged", async () => {
    const r = await run("INV-8301", call("INV-8301"), text(GOOD));
    expect(r.result).toMatchObject({ status: "ok", fields: GOOD });
    const second = r.sent[1].input as ResponsesItem[];
    expect(second.map((i) => i.type ?? i.role)).toEqual(["user", "function_call", "function_call_output"]);
    expect(JSON.parse(second[2].output!)).toEqual({ invoice_number: "INV-8301", text: "INVOICE INV-8301" });
  });
  it("stops an answer with no get_invoice call before it, as on Claude", async () => {
    expect((await run("INV-8301", text(GOOD))).result).toMatchObject({ status: "needs_review", gate: "stop reason" });
  });
  it("stops the wrong total at the gate values, as on Claude: no schema checks the truth", async () => {
    // Built in the test, since tests/fixtures/output/wrong-total.json is not recorded yet.
    const wrong = { ...GOOD, amountCents: GOOD.subtotalCents };
    expect(validate(wrong, checks.tables, checks.schema)).toMatchObject({ status: "needs_review", gate: "values" });
    const r = await run("INV-8301", call("INV-8301"), text(wrong));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "values" });
    expect(r.sent).toHaveLength(4);
    expect(r.dueDateCalls).toEqual([]);
  });
  // TODO(run): skipped until tests/fixtures/output/wrong-total.json is recorded.
  const wrongTotal = fixture("tests/fixtures/output/wrong-total.json");
  it.skipIf(!wrongTotal.usable)("puts the fields of the recorded wrong total through the same validator", () => {
    const fields = JSON.parse(wrongTotal.response!.content.find((b) => b.type === "text")!.text!);
    expect(validate(fields, checks.tables, checks.schema)).toMatchObject({ status: "needs_review", gate: "values" });
  });
});

describe("the 16 cases on OpenAI (step 5)", () => {
  it("are not recorded yet, and the folder says so", () => {
    // TODO(run): when tests/fixtures/openai/extract is recorded, replace this test with a replay of its 16 answers.
    expect(() => loadRun(DIR)).toThrow(NotRecorded);
  });
});
