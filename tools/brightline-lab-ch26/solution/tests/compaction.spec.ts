// Summaries, clearing and the swap (Lab 26, Tasks 3 and 4). No model, no network, no key. Every response is
// built here, except the one fixture, tests/fixtures/compaction/empty-summary.json, which is scripted and says so.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assertSwapped, ON_DEMAND_BETA, summarizeNow, summaryRequest, swapSummary } from "../src/loop/compaction.js";
import { contextManagement, firstMessage, loadSessionConfig, readSession, runSession, sessionBetas, traceText, type BetaMessage, type BetaMessagesClient, type BetaRequest, type SessionConfig } from "../src/loop/session.js";
import { ownCopy, parseTrace, removals, windowAt, type Block, type TraceMessage } from "../src/loop/session-trace.js";
import { CONFIG, runTool, say, scriptedClient, twoInvoiceRun, use, type Scripted } from "./session-helpers.js";

let root: string;
beforeEach(() => { root = mkdtempSync(path.join(tmpdir(), "memory-")); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

const FULL: SessionConfig = {
  ...CONFIG,
  summary: { ...CONFIG.summary, instructions_file: "prompts/month-end-summary.v1.md" },
  memory: { company: "org_brightline", person: "dave", progress_file: "month-end-progress.md" },
  clearing: { beta: "context-management-2025-06-27", type: "clear_tool_uses_20250919", trigger_tokens: 8000, keep_tool_uses: 3, clear_at_least_tokens: 2000, exclude_tools: ["memory"] },
  after_summary: "send_progress_file",
};
const session = readSession("sessions/month-end.md");
const start = (client: BetaMessagesClient, config: SessionConfig, summaryInstructions?: string) =>
  runSession({ client, config, instructions: "x", request: session.request, firstMessage: firstMessage(config.today, session), runTool, memoryRoot: root, summaryInstructions });
const BLOCK: Block = { type: "compaction", content: "The request, word for word: Tell me which open invoices are a problem, and why, with the policy line for each.", encrypted_content: "opaque-1", signature: "sig-1" };

describe("the settings of every request (Tasks 2 and 3)", () => {
  it("one request carries the clearing and the summary by threshold, each with its beta header", async () => {
    const { client, requests } = scriptedClient(twoInvoiceRun());
    await start(client, FULL, "Keep the request word for word. Do not call any tool.");
    expect(requests[0].betas).toEqual(["context-management-2025-06-27", "compact-2026-01-12"]);
    expect(requests[0].context_management).toEqual({ edits: [
      { type: "clear_tool_uses_20250919", trigger: { type: "input_tokens", value: 8000 }, keep: { type: "tool_uses", value: 3 }, clear_at_least: { type: "input_tokens", value: 2000 }, exclude_tools: ["memory"] },
      { type: "compact_20260112", trigger: { type: "input_tokens", value: 50000 }, instructions: "Keep the request word for word. Do not call any tool." },
    ] });
    expect(requests[0].tools!.map((t) => ("name" in t ? t.name : ""))).toEqual(["find_vendor", "list_open_invoices", "get_purchase_order", "search_policy", "memory"]);
  });
  it("keeps the last 3 tool uses, and leaves the memory tool's results out of the clearing", () => {
    const edit = contextManagement(FULL).edits![0] as { keep: unknown; exclude_tools: string[] };
    expect(edit.keep).toEqual({ type: "tool_uses", value: 3 });
    expect(edit.exclude_tools).toEqual(["memory"]);
    expect(sessionBetas(CONFIG)).toEqual(["compact-2026-01-12"]); // Friday's settings: the summary alone
  });
  it("the kit's configuration holds the reference build's settings", () => {
    const c = loadSessionConfig();
    expect(c.clearing?.keep_tool_uses).toBe(3);
    expect(c.clearing?.exclude_tools).toEqual(["memory"]);
    expect(c.memory).toEqual({ company: "org_brightline", person: "dave", progress_file: "month-end-progress.md" });
    expect(readFileSync(c.summary.instructions_file!, "utf8").trim().endsWith("Do not call any tool. Answer with the summary as text only.")).toBe(true);
  });
  it("Task 4's copy has no clearing, keeps the trigger at 50,000, and sends find_vendor with no fields", async () => {
    const c = loadSessionConfig("sessions/month-end.task-4.config.json");
    expect(c.clearing).toBeUndefined();
    expect(c.summary.trigger_tokens).toBe(50000);
    expect(c.find_vendor_fields).toBe("none");
    expect({ ...c, _read_me: "", clearing: undefined, find_vendor_fields: undefined }).toEqual({ ...loadSessionConfig(), _read_me: "", clearing: undefined, find_vendor_fields: undefined });
    const responses = twoInvoiceRun();
    responses[1] = { content: [use("t2", "find_vendor", { vendor_id: "V002", name: null, fields: ["terms"] })] };
    const asked: unknown[] = [];
    const { client, requests } = scriptedClient(responses);
    await runSession({ client, config: c, instructions: "x", request: session.request, firstMessage: firstMessage(c.today, session), memoryRoot: root,
      runTool: async (name, input) => { if (name === "find_vendor") asked.push(input); return runTool(name, input); } });
    expect(asked).toEqual([{ vendor_id: "V002", name: null }, { vendor_id: "V004", name: null }]);
    expect(requests[0].betas).toEqual(["compact-2026-01-12"]);
    expect(JSON.stringify(requests[2].messages)).toContain('"fields":["terms"]'); // your own copy keeps the call as the model wrote it
  });
  it("a clearing leaves your own copy at its full length", async () => {
    const responses = twoInvoiceRun();
    responses[4].context_management = { applied_edits: [{ type: "clear_tool_uses_20250919", cleared_tool_uses: 1, cleared_input_tokens: 6000 }] };
    const { client, requests } = scriptedClient(responses);
    const r = await start(client, FULL);
    const trace = parseTrace(traceText(r.lines));
    expect(removals(trace)).toEqual([{ turn: 5, kind: "clearing", before: 100, after: 100, detail: "1 tool uses and 6000 input tokens cleared" }]);
    expect(ownCopy(trace, 5).length).toBe(9);
    expect(ownCopy(trace, 6).length).toBe(11); // nothing was deleted: two messages were added, as on every turn
    expect(JSON.stringify(requests[5].messages)).toContain("Buckeye Janitorial Supply"); // the first find_vendor result is still sent
  });
});

describe("the memory tool in the session (Task 2)", () => {
  it("serves a memory call from the person's own folder, and the connector never sees it", async () => {
    const responses: Scripted[] = [
      { content: [use("m1", "memory", { command: "create", path: "/memories/month-end-progress.md", file_text: `${session.request}\n` })] },
      { content: [use("m2", "memory", { command: "view", path: "/memories/../../../etc/passwd" })] },
      { content: [say("Done.")] },
    ];
    const { client, requests } = scriptedClient(responses);
    const r = await start(client, FULL);
    expect(readFileSync(path.join(root, "org_brightline", "dave", "month-end-progress.md"), "utf8")).toBe(`${session.request}\n`);
    const results = r.messages.filter((m) => m.role === "user").flatMap((m) => (Array.isArray(m.content) ? m.content : []));
    expect(results.map((b) => b.is_error)).toEqual([false, true]);
    expect(requests).toHaveLength(3);
  });
});

describe("what reads the progress file again after a summary (Task 4, step 4)", () => {
  const withSummary = () => {
    const responses = twoInvoiceRun({ summaryAfterFirst: "The request, word for word: Tell me which open invoices are a problem, and why, with the policy line for each." });
    responses.unshift({ content: [use("m1", "memory", { command: "create", path: "/memories/month-end-progress.md", file_text: `${session.request}\nINV-8316: problem (docs/policies/po-matching.md:9).\n` })] });
    return responses;
  };
  it("with send_progress_file, the loop adds the file's text to the user turn after the summary", async () => {
    const { client, requests } = scriptedClient(withSummary());
    await start(client, FULL);
    const next = requests[6].messages.at(-1)!; // the request after the turn in which the summary arrived
    expect(JSON.stringify(next.content)).toContain("The progress file, /memories/month-end-progress.md, as it stands now");
    expect(JSON.stringify(next.content)).toContain("INV-8316: problem (docs/policies/po-matching.md:9).");
    expect(JSON.stringify(requests[5].messages)).not.toContain("as it stands now");
  });
  it("with none, nothing is added, and only the worker's own view would bring it back", async () => {
    const { client, requests } = scriptedClient(withSummary());
    await start(client, { ...FULL, after_summary: "none" });
    expect(JSON.stringify(requests.at(-1)!.messages)).not.toContain("as it stands now");
  });
});

describe("one summary on demand, and the swap (Task 4, step 5)", () => {
  const copy: TraceMessage[] = [
    { role: "user", content: "Tell me which open invoices are a problem, and why, with the policy line for each." },
    { role: "assistant", content: [say("INV-8316: problem.")] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "t9", content: "{}" }] },
  ];
  const clientFor = (response: Partial<BetaMessage>) => {
    const sent: BetaRequest[] = [];
    const client: BetaMessagesClient = { beta: { messages: { create: async (q) => { sent.push(q); return { usage: { input_tokens: 300, output_tokens: 60 }, content: [], stop_reason: "compaction", ...response } as BetaMessage; } } } };
    return { client, sent };
  };
  it("asks in a request of its own, with no clearing, and reads the stop reason first", async () => {
    const { client, sent } = clientFor({ content: [BLOCK] as never });
    const out = await summarizeNow(client, { model: "claude-sonnet-5-5", system: "x", tools: [], messages: copy as BetaRequest["messages"] }, "Keep the request word for word. Do not call any tool.");
    expect(out).toEqual({ arrived: true, block: BLOCK, usage: { input_tokens: 300, output_tokens: 60 } });
    expect(sent[0].betas).toEqual([ON_DEMAND_BETA]);
    expect(sent[0].compaction).toEqual({ type: "summarize", instructions: "Keep the request word for word. Do not call any tool." });
    expect("context_management" in sent[0]).toBe(false);
    expect("context_management" in summaryRequest({ model: "m", system: "x", tools: [], messages: [] }, "i")).toBe(false);
    // a response that stopped for another reason is not searched for a block
    const other = await summarizeNow(clientFor({ stop_reason: "end_turn", content: [BLOCK] as never }).client, { model: "m", system: "x", tools: [], messages: [] }, "i");
    expect(other.arrived).toBe(false);
  });
  it("test 1: fails a later request that leaves the block out, or changes it", () => {
    const swapped = swapSummary(copy, copy.length, BLOCK);
    expect(swapped).toEqual([{ role: "assistant", content: [BLOCK] }]);
    expect(() => assertSwapped(swapped, BLOCK, copy)).not.toThrow();
    expect(() => assertSwapped([{ role: "user", content: "carry on" }], BLOCK, copy)).toThrow(/leaves the summary block out/);
    expect(() => assertSwapped([{ role: "assistant", content: [{ ...BLOCK, signature: null }] }], BLOCK, copy)).toThrow(/exactly as it came/);
  });
  it("test 2: fails a later request that keeps the summarized messages after the block", () => {
    const later: TraceMessage = { role: "user", content: "Carry on with INV-8317." };
    const swapped = swapSummary([...copy, later], copy.length, BLOCK);
    expect(swapped).toEqual([{ role: "assistant", content: [BLOCK] }, later]);
    expect(() => assertSwapped(swapped, BLOCK, copy)).not.toThrow();
    expect(() => assertSwapped([{ role: "assistant", content: [BLOCK] }, ...copy, later], BLOCK, copy)).toThrow(/keeps summarized messages/);
  });
});

describe("a summary that does not arrive (Task 4, step 6)", () => {
  it("test 3: from the fixture, the loop records it, keeps your own copy as it was, and carries on", async () => {
    const fixture = JSON.parse(readFileSync("tests/fixtures/compaction/empty-summary.json", "utf8"));
    expect(fixture.scripted).toBe(true);
    const responses = twoInvoiceRun();
    // the fixture's response stands in for the turn after the first invoice, with that turn's tool call added
    responses[4] = { content: [...fixture.response.content, use("t5", "find_vendor", { vendor_id: "V004", name: null })], usage: fixture.response.usage };
    const { client, requests } = scriptedClient(responses);
    const r = await start(client, FULL);
    const trace = parseTrace(traceText(r.lines));
    expect(trace.turns[4].summary_missing).toBe(true);
    expect(trace.turns.filter((t) => t.summary_missing)).toHaveLength(1);
    expect(r.stop).toBe("end_turn"); // it carried on to the end of the review
    expect(JSON.stringify(r.messages)).not.toContain('"compaction"'); // the empty block is not in your own copy
    expect(windowAt(trace, 8)).toEqual(ownCopy(trace, 8)); // so nothing was dropped from what is sent
    expect(JSON.stringify(requests.at(-1)!.messages)).toContain("with the policy line for each");
    expect(JSON.stringify(requests.at(-1)!.messages)).not.toContain("as it stands now"); // no summary, so no file is added
    expect(removals(trace)[0].detail).toContain("did not arrive");
  });
});
