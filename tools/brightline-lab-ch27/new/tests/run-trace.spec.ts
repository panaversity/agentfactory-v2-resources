// A run as spans (Lab 27). No model, no network, no key. Every message here is built by the test itself,
// from the lab's data. None is a recording, and none is saved as a fixture.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkReview, type SessionEvent } from "../src/hosted/check-triage.ts";
import { firstRequestOf, isRunTrace, loadRunTrace, openInvoicesOf, parseRunTrace, repeats, RunRecorder, runSummary, SdkRecorder, spanTable, toRunEvents, type RunHead } from "../src/trace/run-trace.ts";
import { NO_PO_LINE, PAGE } from "./session-helpers.ts";

const REQUEST = "Tell me which open invoices are a problem, and why, with the policy line for each.";
const head = (build: RunHead["build"], limits: RunHead["limits"] = { maxTurns: 80, maxCostUsd: 1, maxSeconds: 1800 }): Omit<RunHead, "type" | "format"> => ({
  build, session: "sessions/month-end.md", recorded: false, scripted: false, note: "Built by a test.", date: "2027-04-30", company: "org_brightline",
  request: REQUEST, model: "claude-sonnet-5-5", prices: { checked_on: "", input: 0, output: 0, cacheWrite: 0, cacheRead: 0 }, limits, settings: {},
});
const review = (entries: { invoice: string; decision: string; reason: string }[]) => "```json\n" + JSON.stringify({ review: entries }) + "\n```";
const check = (r: RunRecorder) => checkReview(toRunEvents(r.trace()) as SessionEvent[]);

/** A two-invoice run written as a workflow writes it: the lookups started by code, the search chosen by the model. */
async function workflowRun(entries: { invoice: string; decision: string; reason: string }[]) {
  const r = new RunRecorder(head("workflow"));
  await r.tool({ step: "list the open invoices", name: "list_open_invoices", input: { page_size: 10 } }, async () => ({ ok: true, text: PAGE }));
  await r.tool({ step: "look up the purchase order", invoice: "INV-8316", name: "get_purchase_order", input: { invoice_number: "INV-8316" } }, async () => ({ ok: false, text: "No purchase order for INV-8316." }));
  await r.model({ step: "find the policy line and decide", invoice: "INV-8316", model: "claude-sonnet-5-5", input: { messages: [] } },
    async () => ({ id: "msg_1", content: [{ type: "tool_use", id: "toolu_1", name: "search_policy", input: { query: "no purchase order" } }], stop_reason: "tool_use", usage: { input_tokens: 100, output_tokens: 10 } }));
  await r.tool({ step: "find the policy line and decide", invoice: "INV-8316", name: "search_policy", input: { query: "no purchase order" }, started_by: "model", id: "toolu_1" }, async () => ({ ok: true, text: NO_PO_LINE }));
  r.finish({ stop: "done", turns: 1, cost_usd: 0, answer: review(entries) });
  return r;
}
const GOOD = [{ invoice: "INV-8316", decision: "problem", reason: "It has no purchase order (docs/policies/po-matching.md:9)." }, { invoice: "INV-8317", decision: "ok", reason: "It matches its purchase order." }];

describe("a run your code records", () => {
  it("writes one span a call, in order, and says who started each", async () => {
    const r = await workflowRun(GOOD);
    expect(r.spans.map((s) => [s.n, s.kind, s.name, s.started_by])).toEqual([
      [1, "tool", "list_open_invoices", "code"], [2, "tool", "get_purchase_order", "code"], [3, "model", "claude-sonnet-5-5", "code"], [4, "tool", "search_policy", "model"]]);
    expect(r.spans[1]).toMatchObject({ ok: false, invoice: "INV-8316", step: "look up the purchase order", output: "No purchase order for INV-8316." });
    expect(r.spans[3].id).toBe("toolu_1");
    expect(openInvoicesOf(r.trace())).toEqual(["INV-8316", "INV-8317"]);
  });
  it("keeps a span for a call that throws", async () => {
    const r = new RunRecorder(head("workflow"));
    await expect(r.tool({ step: "look up the vendor", name: "find_vendor", input: { vendor_id: "V002" } }, async () => { throw new Error("the connector is down"); })).rejects.toThrow("down");
    expect(r.spans[0]).toMatchObject({ ok: false, output: "The tool failed: the connector is down" });
  });
  it("marks a limit stop, and no other stop", () => {
    const r = new RunRecorder(head("workflow"));
    expect(r.finish({ stop: "turn_limit", turns: 80, cost_usd: 0.4, answer: "" }).limit_stop).toBe(true);
    expect(new RunRecorder(head("workflow")).finish({ stop: "done", turns: 3, cost_usd: 0.1, answer: "x" }).limit_stop).toBe(false);
    expect(new RunRecorder(head("orchestrator")).finish({ stop: "error_max_turns", turns: 60, cost_usd: null, answer: "" }).limit_stop).toBe(true);
  });
  it("reads back from a file what it wrote, and a long session's trace is not this format", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "run-trace-"));
    try {
      const r = await workflowRun(GOOD);
      writeFileSync(path.join(dir, "run.jsonl"), r.text());
      writeFileSync(path.join(dir, "session.jsonl"), JSON.stringify({ type: "run", session: "sessions/month-end.md" }) + "\n");
      expect(isRunTrace(path.join(dir, "run.jsonl"))).toBe(true);
      expect(isRunTrace(path.join(dir, "session.jsonl"))).toBe(false);
      expect(isRunTrace(path.join(dir, "missing.jsonl"))).toBe(false);
      expect(loadRunTrace(path.join(dir, "run.jsonl"))).toEqual(JSON.parse(JSON.stringify(r.trace())));
      expect(() => loadRunTrace(path.join(dir, "missing.jsonl"))).toThrow("No recorded run");
      expect(() => parseRunTrace(JSON.stringify({ type: "run" }))).toThrow("no run line");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe("the review check reads a run as spans", () => {
  it("passes a review whose problem carries a line that search_policy returned in the run", async () => {
    expect(check(await workflowRun(GOOD))).toEqual([]);
  });
  it("fails a review that skips an open invoice, and one whose line was never returned", async () => {
    expect(check(await workflowRun(GOOD.slice(0, 1)))).toEqual(["INV-8317: it is an open invoice, and the review has no entry for it."]);
    const wrong = [{ ...GOOD[0], reason: "It has no purchase order (docs/policies/po-matching.md:7)." }, GOOD[1]];
    expect(check(await workflowRun(wrong))[0]).toContain("was not returned by search_policy in this run");
  });
  // TODO(editor): decision E13, the spec's proposal. An invoice marked needs_review has an entry, so the check
  // passes it, and a person decides it. The other choice fails the review until a person has decided.
  it("passes an invoice marked needs_review, because it has an entry", async () => {
    const waits = [GOOD[0], { invoice: "INV-8317", decision: "needs_review", reason: "No branch of the workflow covers this invoice. It waits for Ana Morales." }];
    expect(check(await workflowRun(waits))).toEqual([]);
  });
});

describe("a run the Claude Agent SDK streams", () => {
  const sdk = () => {
    const r = new SdkRecorder(head("orchestrator", { maxTurns: 60, maxCostUsd: 1, maxSeconds: 1800 }));
    r.add({ kind: "user", name: "user", id: "user_1", started_by: "code", parent: null, input: `Today is Friday, April 30, 2027.\n\n${REQUEST}`, output: null, ok: true });
    const say = (parent: string | null, id: string, content: unknown[], stop_reason: string | null = null) =>
      r.take({ type: "assistant", parent_tool_use_id: parent, message: { id, content, stop_reason, usage: { input_tokens: 10, output_tokens: 5 } } });
    const result = (parent: string | null, tool_use_id: string, content: string, is_error = false) =>
      r.take({ type: "user", parent_tool_use_id: parent, message: { content: [{ type: "tool_result", tool_use_id, content, is_error }] } });
    // One response, streamed as two messages with one id: a line of text, then a tool call.
    say(null, "msg_a", [{ type: "text", text: "I will list the open invoices." }]);
    say(null, "msg_a", [{ type: "tool_use", id: "toolu_list", name: "mcp__brightline__list_open_invoices", input: { page_size: 10 } }], "tool_use");
    result(null, "toolu_list", PAGE);
    // The parent starts a subagent. The brief is the input of that call.
    say(null, "msg_b", [{ type: "tool_use", id: "toolu_agent", name: "Agent", input: { subagent_type: "policy-search", description: "Find a line", prompt: "What is the rule for an invoice with no purchase order?" } }], "tool_use");
    r.take({ type: "user", parent_tool_use_id: "toolu_agent", message: { content: [{ type: "text", text: "What is the rule for an invoice with no purchase order?" }] } });
    say("toolu_agent", "msg_c", [{ type: "tool_use", id: "toolu_search", name: "mcp__brightline__search_policy", input: { query: "no purchase order" } }], "tool_use");
    result("toolu_agent", "toolu_search", NO_PO_LINE);
    say("toolu_agent", "msg_d", [{ type: "text", text: "An invoice with no PO is held until the buyer raises one. (docs/policies/po-matching.md:9)" }], "end_turn");
    result(null, "toolu_agent", "An invoice with no PO is held until the buyer raises one. (docs/policies/po-matching.md:9)");
    say(null, "msg_e", [{ type: "text", text: review(GOOD) }], "end_turn");
    r.take({ type: "result", subtype: "success", num_turns: 3, total_cost_usd: 0.0421, result: review(GOOD) });
    return r;
  };
  it("joins the blocks of one streamed response into one model span", () => {
    const first = sdk().spans.filter((s) => s.kind === "model")[0];
    expect((first.output as { type: string }[]).map((b) => b.type)).toEqual(["text", "tool_use"]);
    expect(first).toMatchObject({ started_by: "harness", stop_reason: "tool_use", parent: null });
  });
  it("marks every step that ran inside a subagent with the id of the parent's call that started it", () => {
    const r = sdk();
    expect(r.spans.filter((s) => s.parent === "toolu_agent").map((s) => [s.kind, s.name.split("__").pop()])).toEqual([["user", "user"], ["model", "claude-sonnet-5-5"], ["tool", "search_policy"], ["model", "claude-sonnet-5-5"]]);
    const start = r.spans.find((s) => s.kind === "subagent")!;
    expect(start).toMatchObject({ name: "policy-search", id: "toolu_agent", started_by: "model", parent: null, ok: true });
    expect(start.output).toContain("(docs/policies/po-matching.md:9)");
    expect(r.spans.filter((s) => s.kind === "tool").every((s) => s.started_by === "model")).toBe(true);
  });
  it("shows what the subagent was given, beside the brief the parent wrote", () => {
    const first = firstRequestOf(sdk().trace(), "toolu_agent");
    expect(first.received).toEqual([first.brief]);
    expect(first.received.join("\n")).not.toContain(REQUEST); // nothing of the parent's conversation
  });
  it("lets the check find a policy line where the search ran, inside the subagent", () => {
    const r = sdk();
    expect(check(r)).toEqual([]);
    expect(r.end).toMatchObject({ stop: "success", limit_stop: false, turns: 3, cost_usd: 0.0421 });
    const text = runSummary(r.trace());
    expect(text).toContain(`The request, word for word: "${REQUEST}"`);
    expect(text).toContain("Turns: 3, stopped on success");
    expect(text).toContain("Open invoices: 2");
    expect(text).toContain("Cost: $0.0421 of a $1.00 budget");
    expect(text).toContain("0 started by code, 3 chosen by the model, 1 of them starting a subagent");
  });
});

describe("reading a run that went wrong", () => {
  it("counts a call that repeats the call before it, and says when no line ended the run", async () => {
    const r = new RunRecorder(head("sdk-worker", { maxTurns: null, maxCostUsd: null, maxSeconds: null }));
    for (let i = 0; i < 5; i++) await r.tool({ step: "", name: "mcp__brightline__search_policy", input: { query: "no purchase order" }, started_by: "model" }, async () => ({ ok: true, text: "try again" }));
    expect(repeats(r.trace())).toEqual([{ name: "search_policy", input: '{"query":"no purchase order"}', times: 5, first: 1 }]);
    expect(spanTable(r.trace())).toContain("the file has no end line");
    expect(spanTable(r.trace(), { withEnd: false })).not.toContain("end line");
    expect(runSummary(r.trace())).toContain("Limits: turns not set, budget not set, seconds not set");
    expect(runSummary(r.trace())).toContain("Cost: not known");
  });
});
