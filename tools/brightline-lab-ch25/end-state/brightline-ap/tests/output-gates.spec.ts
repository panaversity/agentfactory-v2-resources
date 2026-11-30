// The three gates (Lab 25, Task 4; 25.9 and 25.10). No model, no network, no key.
//
// The first three tests each read one fixture in tests/fixtures/output/. refusal.json is scripted, and says
// so. max-tokens.json and wrong-total.json are not recorded yet, so their two tests are skipped: TODO(run).
// Until then, the tests under "every branch" give each gate a response built in the test. Those are test
// inputs. They are not recordings, and no file holds them.
import { describe, expect, it } from "vitest";
import { countByGate, decide, HIGHER_LIMIT_FACTOR, replayGates, runGates, startState, type ApiResponse } from "../src/extract/gates.ts";
import { extractionRequest, MAX_TOKENS } from "../src/extract/extract-invoice.ts";
import { answers, asks, checks, depsFor, fixture, GOOD, plays, says } from "./extract-helpers.ts";

const request = (ref: string) => extractionRequest(ref, "the rules", "a-model", checks.schema);
const run = async (ref: string, ...responses: ApiResponse[]) => {
  const { deps, dueDateCalls } = depsFor(ref);
  const { client, requests } = plays(...responses);
  const exchange = await runGates(client, request(ref), deps);
  return { ...exchange, sent: requests, dueDateCalls };
};
const WRONG_TOTAL = { ...GOOD, amountCents: GOOD.subtotalCents };

describe("three gates, three fixtures (step 4)", () => {
  const refusal = fixture("tests/fixtures/output/refusal.json");
  const cut = fixture("tests/fixtures/output/max-tokens.json");
  const wrong = fixture("tests/fixtures/output/wrong-total.json");

  it("refusal.json: needs_review at the gate stop reason, no parse, and no second request", async () => {
    expect(refusal.scripted).toBe(true); // written by hand from the documented shape, and labelled so
    const r = await run("INV-8340", refusal.response!);
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect((r.result as { reason: string }).reason).toContain("declined");
    expect(r.sent).toHaveLength(1);
    expect(r.dueDateCalls).toEqual([]);
  });
  // TODO(run): skipped until tests/fixtures/output/max-tokens.json is recorded.
  it.skipIf(!cut.usable)("max-tokens.json: exactly one more request, with a higher token limit, then needs_review at the gate stop reason", async () => {
    const r = await run("INV-8340", cut.response!); // the second request is answered with the same cut answer
    expect(r.sent.map((s) => s.max_tokens)).toEqual([MAX_TOKENS, MAX_TOKENS * HIGHER_LIMIT_FACTOR]);
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect(r.dueDateCalls).toEqual([]);
  });
  // TODO(run): skipped until tests/fixtures/output/wrong-total.json is recorded.
  it.skipIf(!wrong.usable)("wrong-total.json: needs_review at the gate values, with a reason that names the total", async () => {
    const ref = (wrong as unknown as { invoice: string }).invoice;
    const r = await run(ref, asks(ref), wrong.response!); // each retry is answered with the same wrong total
    expect(r.result).toMatchObject({ status: "needs_review", gate: "values" });
    expect((r.result as { reason: string }).reason).toContain("The total does not add up");
    expect(r.sent).toHaveLength(4);
    expect(r.dueDateCalls).toEqual([]);
  });
});

describe("every branch of the first gate, on responses built in the test", () => {
  it("reads the stop reason before it parses: a decline whose content holds a whole answer is still not read", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers(GOOD, "refusal"));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect(r.sent).toHaveLength(2); // the tool's result, and nothing after the decline
    expect(r.dueDateCalls).toEqual([]);
  });
  it("tool_use is not an answer yet: it runs get_invoice, returns its result and calls again", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers(GOOD));
    expect(r.result).toMatchObject({ status: "ok", fields: GOOD, dueDate: "2027-03-03" });
    expect(r.dueDateCalls).toHaveLength(1);
  });
  it("max_tokens: a cut answer is failed even when its text parses, and is asked for once more with a higher limit", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers(GOOD, "max_tokens"));
    expect(r.sent.map((s) => s.max_tokens)).toEqual([MAX_TOKENS, MAX_TOKENS, MAX_TOKENS * HIGHER_LIMIT_FACTOR]);
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect((r.result as { reason: string }).reason).toContain("cut at the token limit twice");
    expect(r.dueDateCalls).toEqual([]);
  });
  it("max_tokens, then a whole answer on the higher limit: it goes on", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers(GOOD, "max_tokens"), answers(GOOD));
    expect(r.result.status).toBe("ok");
    expect(r.sent).toHaveLength(3);
  });
  it("model_context_window_exceeded: cut too, and nothing is sent again", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers(GOOD, "model_context_window_exceeded"));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect(r.sent).toHaveLength(2);
    expect(r.dueDateCalls).toEqual([]);
  });
  it.each(["pause_turn", "stop_sequence", null])("any other stop reason (%s) is needs_review", async (stop) => {
    const r = await run("INV-8301", asks("INV-8301"), answers(GOOD, stop));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect(r.dueDateCalls).toEqual([]);
  });
  it("end_turn with no get_invoice call before it is needs_review", async () => {
    const r = await run("INV-8301", answers(GOOD));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
  });
  it("a model that only ever asks for the tool does not loop", async () => {
    const r = await run("INV-8301", asks("INV-8301"));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "stop reason" });
    expect(r.sent).toHaveLength(3);
  });
});

describe("the second gate: the schema", () => {
  it("stops text with no JSON value in it, and keeps the text for Ana", async () => {
    const r = await run("INV-8301", asks("INV-8301"), says("I could not read this invoice."));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "schema" });
    expect((r.result as { reason: string }).reason).toContain("I could not read this invoice.");
    expect(r.sent).toHaveLength(2); // the schema gate does not ask again
  });
  it("stops a shape the full schema refuses", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers({ ...GOOD, terms: "Net 30 days" }));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "schema" });
    expect(r.dueDateCalls).toEqual([]);
  });
  it("matches an enum value ignoring case, and passes on the list's own spelling", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers({ ...GOOD, terms: "net 30" }));
    expect(r.result).toMatchObject({ status: "ok", fields: { terms: "Net 30" } });
    expect(r.dueDateCalls).toEqual([["2027-02-01", "Net 30"]]);
  });
  it("leaves a range to the third gate: a negative amount stops at values, not at schema", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers({ ...GOOD, taxCents: -33663, subtotalCents: 516163 }));
    expect(r.result).toMatchObject({ status: "needs_review", gate: "values" });
    expect(r.sent).toHaveLength(2); // a range is never sent back
  });
});

describe("the third gate: the values, and what is sent back", () => {
  it("sends a wrong total back at most twice, then hands the invoice to Ana", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers(WRONG_TOTAL));
    expect(r.sent).toHaveLength(4); // the task, the tool's result, and two rounds
    expect(r.sent[2].messages.at(-1)).toMatchObject({ role: "user" });
    expect(String(r.sent[2].messages.at(-1)!.content)).toContain("The total does not add up");
    expect(r.result).toMatchObject({ status: "needs_review", gate: "values" });
    expect(r.dueDateCalls).toEqual([]);
  });
  it("accepts the answer when the model reads the total again and it adds up", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers(WRONG_TOTAL), answers(GOOD));
    expect(r.result.status).toBe("ok");
    expect(r.sent).toHaveLength(3);
  });
  it.each([["a vendor", { vendorId: "V999" }], ["a purchase order", { poNumber: "PO-9999" }]])("sends %s that is not in the tables back once, and stops when the same value comes back", async (_name, change) => {
    const r = await run("INV-8301", asks("INV-8301"), answers({ ...GOOD, ...change }));
    expect(r.sent).toHaveLength(3);
    expect(r.result).toMatchObject({ status: "needs_review", gate: "values" });
  });
  it("never sends back terms of other", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers({ ...GOOD, terms: "other" }));
    expect(r.sent).toHaveLength(2);
    expect(r.result).toEqual({ status: "needs_review", gate: "values", reason: "terms is other: the invoice's terms are not one of the five." });
    expect(r.dueDateCalls).toEqual([]);
  });
  it("passes a null purchase order, and does not ask again for it", async () => {
    const r = await run("INV-8301", asks("INV-8301"), answers({ ...GOOD, poNumber: null }));
    expect(r.result.status).toBe("ok");
    expect(r.sent).toHaveLength(2);
  });
});

describe("replay, and the count by gate (steps 6 and 7)", () => {
  const { deps } = depsFor("INV-8301");
  it("judges a recorded exchange with the same lines as a live one", () => {
    expect(replayGates([asks("INV-8301"), answers(GOOD)], request("INV-8301"), deps).result.status).toBe("ok");
    expect(replayGates([answers(GOOD)], request("INV-8301"), deps).result).toMatchObject({ gate: "stop reason" });
    expect(replayGates([asks("INV-8301")], request("INV-8301"), deps).result).toMatchObject({ status: "needs_review" });
    expect(replayGates([asks("INV-8301"), answers(GOOD), answers(GOOD)], request("INV-8301"), deps).result).toMatchObject({ status: "needs_review" });
  });
  it("decides from one response, and calls nothing", () => {
    expect(decide(startState(request("INV-8301")), says("", "refusal"), deps)).toMatchObject({ kind: "done", result: { gate: "stop reason" } });
  });
  it("counts every invoice once: passed, or the first gate that stopped it", async () => {
    const results = [
      { invoice: "a", result: (await run("INV-8301", asks("INV-8301"), answers(GOOD))).result },
      { invoice: "b", result: (await run("INV-8301", says("", "refusal"))).result },
      { invoice: "c", result: (await run("INV-8301", asks("INV-8301"), says("No."))).result },
      { invoice: "d", result: (await run("INV-8301", asks("INV-8301"), answers({ ...WRONG_TOTAL, terms: "other" }))).result },
    ];
    const count = countByGate(results);
    expect(count.passed).toBe(1);
    expect(Object.fromEntries(Object.entries(count.stopped).map(([gate, list]) => [gate, list.map((x) => x.invoice)]))).toEqual({ "stop reason": ["b"], schema: ["c"], values: ["d"] });
    expect(count.passed + Object.values(count.stopped).flat().length).toBe(results.length);
  });
});
