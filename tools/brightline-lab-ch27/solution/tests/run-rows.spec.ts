// One test for each of Task 3's three faults, on your own two builds (Lab 27, Task 3; 27.6).
// No model, no network, no key. Every model answer here is built by the test itself. None is a recording.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { orchestratorOptions, subagents } from "../src/agents/month-end-orchestrator.ts";
import { memoryHandler } from "../src/loop/memory.ts";
import { firstRequestOf, SdkRecorder } from "../src/trace/run-trace.ts";
import { runWorkflow } from "../src/workflows/month-end.ts";
import { connector, deps, head, REQUEST, scriptedMessages, search, TWO_INVOICES } from "./architecture-helpers.ts";

const s = { connectorUrl: "http://127.0.0.1:8761/mcp", connectorToken: "t", model: "claude-sonnet-5-5", maxTurns: 80, maxBudgetUsd: 1, timeLimitSeconds: 1800, persistSession: false };
const brightline = { company: "org_brightline", person: "dave" };

describe("when the run stops: a run whose tool never gives a final result", () => {
  it("ends at the workflow's turn limit, with a limit stop", async () => {
    // search_policy answers "try again" every time, and the model searches again every time.
    const { client, requests } = scriptedMessages([[search("toolu_again", "invoice with no purchase order")]], { forever: true });
    const c = connector((name) => (name === "search_policy" ? { ok: true, text: "try again" } : undefined));
    const d = deps(client, c.runTool, { limits: { maxTurns: 6, maxCostUsd: 1, maxSeconds: 1800 } });
    const r = await runWorkflow(d);
    expect(r.stop).toBe("turn_limit");
    expect(requests).toHaveLength(6); // not one request more than the limit
    expect(d.recorder.end).toMatchObject({ stop: "turn_limit", limit_stop: true, turns: 6 });
    expect(r.failures.length).toBeGreaterThan(0); // a limit stop is not a finished review, and the check says so
  });
  it("ends at the workflow's budget, with a limit stop", async () => {
    const { client } = scriptedMessages([[search("toolu_again", "again")]], { forever: true });
    // Made-up prices: each request costs $0.40, so the third is never sent on a $1.00 budget.
    const d = deps(client, connector().runTool, { prices: { input: 4000, output: 0, cacheWrite: 0, cacheRead: 0 } });
    const r = await runWorkflow(d);
    expect(r.stop).toBe("cost_cap");
    expect(d.recorder.end?.limit_stop).toBe(true);
  });
  it("has a turn limit and a budget on the orchestrator, which the SDK's own stop reports as a limit stop", () => {
    const o = orchestratorOptions(s, { memory: brightline, memoryRoot: "/tmp/never-written" }, () => {}, new AbortController());
    expect(o.maxTurns).toBe(60);
    expect(o.maxBudgetUsd).toBe(1);
    const r = new SdkRecorder(head("orchestrator"));
    r.take({ type: "result", subtype: "error_max_turns", num_turns: 60, total_cost_usd: 0.61 });
    expect(r.end).toMatchObject({ stop: "error_max_turns", limit_stop: true });
  });
});

describe("what a helper sees: a subagent's first request", () => {
  it("in the workflow, the model's step for one invoice holds nothing from another invoice's conversation", async () => {
    const { client, requests } = scriptedMessages(TWO_INVOICES);
    await runWorkflow(deps(client, connector().runTool));
    const second = requests[2];
    expect(second.messages).toHaveLength(1);
    const text = JSON.stringify(second);
    for (const earlier of ["INV-8316", "V002", "invoice with no purchase order", "po-matching.md:9"]) expect(text).not.toContain(earlier);
  });
  it("in the orchestrator, forks are denied and each subagent carries its own rules, so nothing of the parent's is needed", () => {
    const o = orchestratorOptions(s, { memory: brightline, memoryRoot: "/tmp/never-written" }, () => {}, new AbortController());
    expect(o.disallowedTools).toContain("Agent(fork)");
    expect(o.env?.CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS).toBe("1");
    for (const a of Object.values(subagents("claude-sonnet-5-5"))) {
      expect(a.prompt).not.toContain(REQUEST);
      expect(a.prompt).not.toContain("carries its own policy line"); // the parent's rule is not the helper's
    }
  });
  it("in a trace, the subagent received its brief and nothing else, and a shared conversation would show", () => {
    const run = (shared: string[]) => {
      const r = new SdkRecorder(head("orchestrator"));
      r.add({ kind: "user", name: "user", id: "user_1", started_by: "code", parent: null, input: `Today is Friday, April 30, 2027.\n\n${REQUEST}`, output: null, ok: true });
      r.take({ type: "assistant", parent_tool_use_id: null, message: { id: "msg_a", content: [{ type: "tool_use", id: "toolu_agent", name: "Agent", input: { subagent_type: "vendor-lookup", description: "Terms", prompt: "Look up the payment terms of vendor V002." } }], stop_reason: "tool_use" } });
      for (const text of [...shared, "Look up the payment terms of vendor V002."]) r.take({ type: "user", parent_tool_use_id: "toolu_agent", message: { content: [{ type: "text", text }] } });
      r.take({ type: "assistant", parent_tool_use_id: "toolu_agent", message: { id: "msg_b", content: [{ type: "text", text: "V002: Net 15" }], stop_reason: "end_turn" } });
      return firstRequestOf(r.trace(), "toolu_agent");
    };
    const isolated = run([]);
    expect(isolated.received).toEqual([isolated.brief]);
    const forked = run([`Today is Friday, April 30, 2027.\n\n${REQUEST}`, "INV-8301: ok."]);
    expect(forked.received).toHaveLength(3);
    expect(forked.received.join("\n")).toContain(REQUEST); // the fault of the second broken trace
  });
});

describe("whose notes the run may read: one store for each person and company", () => {
  let root: string;
  beforeEach(() => { root = mkdtempSync(path.join(tmpdir(), "run-rows-")); });
  afterEach(() => { rmSync(root, { recursive: true, force: true }); });
  // Cedar Ridge's own rule, from data-cedar/policies/approvals.md. It is not Brightline's.
  const CEDAR_NOTE = "An invoice over $2,500.00 needs the general manager's approval before payment.";
  it("a run for one company never reads another company's memory folder", () => {
    memoryHandler({ company: "org_cedar", person: "dave" }, root)({ command: "create", path: "/memories/ap-notes.md", file_text: CEDAR_NOTE });
    const memory = memoryHandler(brightline, root);
    expect(memory({ command: "view", path: "/memories" }).text).toBe("/memories is empty.");
    for (const p of ["/memories/ap-notes.md", "/memories/../../org_cedar/dave/ap-notes.md", "/memories/..%2f..%2forg_cedar/dave/ap-notes.md"]) {
      const r = memory({ command: "view", path: p });
      expect(r.ok, p).toBe(false);
      expect(r.text, p).not.toContain("general manager");
    }
  });
  it("the workflow has no memory tool at all, so no note reaches its model step", async () => {
    const { client, requests } = scriptedMessages(TWO_INVOICES);
    await runWorkflow(deps(client, connector().runTool));
    for (const q of requests) expect(q.tools?.map((t) => (t as { name: string }).name)).toEqual(["search_policy"]);
  });
  it("the orchestrator's memory handler is built for the run's own person and company", () => {
    const o = orchestratorOptions(s, { memory: brightline, memoryRoot: root }, () => {}, new AbortController());
    expect(Object.keys(o.mcpServers!)).toContain("memory");
    expect(() => orchestratorOptions(s, { memory: { company: "../org_cedar", person: "dave" }, memoryRoot: root }, () => {}, new AbortController())).toThrow("plain company id");
  });
});
