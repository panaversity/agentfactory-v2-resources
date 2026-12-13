// Stand-ins for Lab 27's tests. Every model answer here is built by the test itself, from the lab's data.
// None is a recording, and none is saved as a fixture.
import type Anthropic from "@anthropic-ai/sdk";
import type { ToolOutcome } from "../src/loop/tools.ts";
import { RunRecorder, type RunHead } from "../src/trace/run-trace.ts";
import type { MessagesClient, WorkflowDeps } from "../src/workflows/month-end.ts";
import { NO_PO_LINE, PAGE } from "./session-helpers.ts";

export const REQUEST = "Tell me which open invoices are a problem, and why, with the policy line for each.";
export const head = (build: RunHead["build"]): Omit<RunHead, "type" | "format"> => ({
  build, session: "sessions/month-end.md", recorded: false, scripted: false, note: "Built by a test.", date: "2027-04-30", company: "org_brightline",
  request: REQUEST, model: "claude-sonnet-5-5", prices: { checked_on: "", input: 0, output: 0, cacheWrite: 0, cacheRead: 0 },
  limits: { maxTurns: 80, maxCostUsd: 1, maxSeconds: 1800 }, settings: {},
});

type Answer = Anthropic.ContentBlock[] | ((request: Anthropic.MessageCreateParamsNonStreaming) => Anthropic.ContentBlock[]);
export const search = (id: string, query: string) => ({ type: "tool_use", id, name: "search_policy", input: { query } }) as unknown as Anthropic.ContentBlock;
export const use = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input }) as unknown as Anthropic.ContentBlock;
export const say = (text: string) => ({ type: "text", text }) as unknown as Anthropic.ContentBlock;
export const decide = (decision: string, reason: string) => say("```json\n" + JSON.stringify({ decision, reason }) + "\n```");

/** A Messages client that answers from a list, one answer a request, and keeps every request it was sent.
 *  With `forever`, the last answer is given again and again: a model that never stops asking for a tool. */
export function scriptedMessages(answers: Answer[], o: { forever?: boolean } = {}): { client: MessagesClient; requests: Anthropic.MessageCreateParamsNonStreaming[] } {
  const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
  let n = 0;
  const client: MessagesClient = { messages: { create: async (request) => {
    requests.push(structuredClone(request));
    const a = answers[o.forever ? Math.min(n, answers.length - 1) : n];
    n++;
    if (!a) throw new Error("the test's client has no more answers");
    const content = typeof a === "function" ? a(request) : a;
    return {
      id: `msg_test_${n}`, type: "message", role: "assistant", model: request.model, content,
      stop_reason: content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null,
      usage: { input_tokens: 100, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    } as unknown as Anthropic.Message;
  } } };
  return { client, requests };
}

const VENDORS: Record<string, string> = { V002: "Buckeye Janitorial Supply", V004: "Great Lakes Packaging Co." };
/** The connector's answers for the two-invoice page of tests/session-helpers.ts, and every call it was sent. */
export function connector(more: (name: string, input: Record<string, unknown>) => ToolOutcome | undefined = () => undefined) {
  const calls: { name: string; input: Record<string, unknown> }[] = [];
  const runTool = async (name: string, given: unknown): Promise<ToolOutcome> => {
    const input = given as Record<string, unknown>;
    calls.push({ name, input });
    const special = more(name, input);
    if (special) return special;
    if (name === "list_open_invoices") return { ok: true, text: PAGE };
    if (name === "find_vendor") {
      const id = String(input.vendor_id);
      return VENDORS[id] ? { ok: true, text: JSON.stringify({ vendors: [{ vendor_id: id, vendor_name: VENDORS[id], terms: "Net 15" }] }) }
        : { ok: false, text: `No vendor with the id ${id}. Check the id on the invoice.` };
    }
    if (name === "get_purchase_order") {
      return input.invoice_number === "INV-8317" ? { ok: true, text: JSON.stringify({ po_number: "PO-7013", vendor_id: "V004", invoice_number: "INV-8317", amount_cents: 92000, match: "matched" }) }
        : { ok: false, text: `No purchase order for ${String(input.invoice_number)}. Policy: an invoice with no PO is held until the buyer raises one.` };
    }
    if (name === "search_policy") return { ok: true, text: NO_PO_LINE };
    return { ok: false, text: `Tool ${name} is not allowed for this worker.` };
  };
  return { runTool, calls };
}

export function deps(client: MessagesClient, runTool: WorkflowDeps["runTool"], more: Partial<WorkflowDeps> = {}): WorkflowDeps {
  return {
    client, runTool, recorder: new RunRecorder(head("workflow")), model: "claude-sonnet-5-5",
    limits: { maxTurns: 80, maxCostUsd: 1, maxSeconds: 1800 }, prices: { input: 1, output: 1, cacheWrite: 1, cacheRead: 1 }, // made-up prices, for the tests only
    today: "Friday, April 30, 2027", request: REQUEST, prompts: { withPurchaseOrder: "WITH-PO PROMPT", noPurchaseOrder: "NO-PO PROMPT" }, ...more,
  };
}

/** The model's answers for the two invoices, in the workflow's order: INV-8316 (no purchase order), then INV-8317. */
export const TWO_INVOICES: Answer[] = [
  [search("toolu_a", "invoice with no purchase order")],
  [decide("problem", "It has no purchase order (docs/policies/po-matching.md:9).")],
  [decide("ok", "It matches its purchase order, PO-7013.")],
];
