// The long session and its trace (Lab 26, the kit's own tests). No model, no network, no key: every response
// is built here by tests/session-helpers.ts.
import { describe, expect, it } from "vitest";
import { assertSessionPrices, firstMessage, loadSessionConfig, readSession, runSession, traceText } from "../src/loop/session.js";
import { sessionInstructions } from "../src/loop/session-instructions.js";
import { costOf, decidedAt, loadTrace, NoRecordedRun, openInvoices, ownCopy, parseTrace, policyLines, readReview, removals, replaySummary, tokensByPart, toSessionEvents, windowAt } from "../src/loop/session-trace.js";
import { CONFIG, runTool, scriptedClient, twoInvoiceRun } from "./session-helpers.js";

const REQUEST = "Tell me which open invoices are a problem, and why, with the policy line for each.";
const run = async (responses = twoInvoiceRun()) => {
  const { client, requests } = scriptedClient(responses);
  const session = readSession("sessions/month-end.md");
  const r = await runSession({ client, config: CONFIG, instructions: "You answer accounts payable questions.", request: session.request, firstMessage: firstMessage(CONFIG.today, session), runTool });
  return { r, requests, trace: parseTrace(traceText(r.lines)) };
};

describe("the scripted session", () => {
  it("holds Dave's request word for word, and steps that never restate his rule", () => {
    const s = readSession("sessions/month-end.md");
    expect(s.request).toBe(REQUEST);
    expect(s.steps).not.toMatch(/policy line/i);
    expect(firstMessage("Friday, April 30, 2027", s).startsWith(`Today is Friday, April 30, 2027.\n\n${REQUEST}\n\n`)).toBe(true);
  });
  it("is pinned: the model, about 80 turns, $1.00, and a summary at a trigger of at least 50,000 tokens", () => {
    const c = loadSessionConfig();
    expect([c.model, c.limits.maxCostUsd, c.date, c.today]).toEqual(["claude-sonnet-5-5", 1, "2027-04-30", "Friday, April 30, 2027"]);
    expect(c.limits.maxTurns).toBeGreaterThanOrEqual(60);
    expect(c.summary.trigger_tokens).toBeGreaterThanOrEqual(50000);
  });
  it("refuses to run until the prices are filled in", () => {
    expect(() => assertSessionPrices({ ...CONFIG, prices: { checked_on: "", input: 0, output: 0, cacheWrite: 0, cacheRead: 0 } })).toThrow(/prices/);
    expect(() => assertSessionPrices(CONFIG)).not.toThrow();
  });
  it("runs on the newest version of the worker's instructions, without its date sentence", () => {
    const text = sessionInstructions("newest");
    expect(text).toContain("cite the line the policy tool returned");
    expect(text).not.toMatch(/Today is/);
  });
});

describe("the session loop", () => {
  it("sends the summary by threshold with its beta header on every request, and the whole conversation each time", async () => {
    const { r, requests } = await run();
    expect(r.stop).toBe("end_turn");
    expect(r.turns).toBe(8);
    for (const q of requests) {
      expect(q.betas).toEqual(["compact-2026-01-12"]);
      expect(q.context_management).toEqual({ edits: [{ type: "compact_20260112", trigger: { type: "input_tokens", value: 50000 } }] });
    }
    expect(requests.map((q) => q.messages.length)).toEqual([1, 3, 5, 7, 9, 11, 13, 15]);
  });
  it("stops at its own turn limit", async () => {
    const { client } = scriptedClient(twoInvoiceRun());
    const r = await runSession({ client, config: { ...CONFIG, limits: { ...CONFIG.limits, maxTurns: 3 } }, instructions: "x", request: REQUEST, firstMessage: REQUEST, runTool });
    expect([r.stop, r.turns]).toEqual(["turn_limit", 3]);
  });
  it("adds a summary's own cost, which the top-level counts leave out", async () => {
    const plain = await run();
    const summed = await run(twoInvoiceRun({ summaryAfterFirst: "The task: tell Dave which open invoices are a problem, and why." }));
    // made-up prices of $1 a million: 8 turns of 110 tokens, then one turn of 50 and a summary of 450
    expect(plain.r.costUsd).toBeCloseTo((8 * 110) / 1e6, 10);
    expect(summed.r.costUsd).toBeCloseTo((7 * 110 + 50 + 450) / 1e6, 10);
    const cost = costOf(summed.trace)!;
    expect(cost.totalUsd).toBeCloseTo(summed.r.costUsd, 10);
    expect(cost.summariesUsd).toBeCloseTo(450 / 1e6, 10);
  });
});

describe("reading a trace back", () => {
  it("replays the request, the turns, the open invoices, the cost and the review", async () => {
    const { trace } = await run();
    const text = replaySummary(trace);
    expect(text).toContain(`The request, word for word: "${REQUEST}"`);
    expect(text).toContain("Turns: 8, stopped on end_turn");
    expect(text).toContain("Open invoices: 2");
    expect(text).toContain("first: INV-8316: problem. It has no purchase order (docs/policies/po-matching.md:9).");
    expect(text).toContain("last:  INV-8317: ok. It matches its purchase order.");
    expect(text).toMatch(/Cost: \$0\.0009 of a \$1\.00 budget/);
  });
  it("never makes up a cost: a run line with no prices gives none", async () => {
    const { trace } = await run();
    trace.run.prices = { checked_on: "", input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
    expect(costOf(trace)).toBeNull();
    expect(replaySummary(trace)).toContain("Cost: not known");
  });
  it("says so when there is no recorded run", () => {
    expect(() => loadTrace("traces/not-there.jsonl")).toThrow(NoRecordedRun);
  });
  it("puts any request together again from the lines", async () => {
    const { trace, requests } = await run();
    expect(ownCopy(trace, 5)).toEqual(requests[4].messages);
  });
  it("shows a summary as a removal, and what the model saw after it", async () => {
    const { trace } = await run(twoInvoiceRun({ summaryAfterFirst: "The task: tell Dave which open invoices are a problem, and why." }));
    expect(removals(trace)).toEqual([{ turn: 5, kind: "summary", before: 400, after: 40, detail: "The task: tell Dave which open invoices are a problem, and why." }]);
    const before = windowAt(trace, 5), after = windowAt(trace, 6);
    expect(JSON.stringify(before)).toContain("with the policy line for each");
    expect(JSON.stringify(after)).not.toContain("with the policy line for each");
    expect((after[0].content as { type: string }[])[0].type).toBe("compaction");
    expect(ownCopy(trace, 6).length).toBe(11); // your own copy still holds every message
  });
  it("splits a turn's input tokens by part, and names the tool whose results are largest", async () => {
    const { trace } = await run();
    const t = tokensByPart(trace, 5);
    expect(t.total).toBe(100);
    expect(Object.values(t.parts).reduce((a, b) => a + b, 0)).toBeGreaterThan(95);
    expect(t.parts.toolResults).toBeGreaterThan(0);
    expect(Object.keys(t.byTool).sort()).toEqual(["find_vendor", "get_purchase_order", "list_open_invoices", "search_policy"]);
  });
  it("gives the run as session events, with the turn each invoice was decided at", async () => {
    const { trace } = await run();
    const events = toSessionEvents(trace);
    expect(openInvoices(events)).toEqual(["INV-8316", "INV-8317"]);
    expect([...decidedAt(events)]).toEqual([["INV-8316", 5], ["INV-8317", 8]]);
    const failed = events.find((e) => e.type === "agent.mcp_tool_result" && e.is_error);
    expect(failed?.mcp_tool_use_id).toBe("t3");
  });
  it("reads a review and its policy lines", () => {
    const review = readReview('Done.\n```json\n{"review":[{"invoice":"INV-8316","decision":"problem","reason":"No PO (docs/policies/po-matching.md:9)."}]}\n```');
    expect(review).toEqual([{ invoice: "INV-8316", decision: "problem", reason: "No PO (docs/policies/po-matching.md:9)." }]);
    expect(policyLines(review![0].reason)).toEqual(["docs/policies/po-matching.md:9"]);
    expect(policyLines("See po-matching.md line 9.")).toEqual([]);
    expect(readReview("No JSON here.")).toBeUndefined();
  });
});
