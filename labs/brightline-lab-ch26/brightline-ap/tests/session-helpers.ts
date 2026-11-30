// Stand-ins for the long session's tests (Lab 26). Every response here is built by the test itself, from
// the lab's data. None is a recording, and none is saved as a fixture.
import type { BetaMessage, BetaMessagesClient, BetaRequest, SessionConfig } from "../src/loop/session.js";
import type { Block } from "../src/loop/session-trace.js";

export const CONFIG: SessionConfig = {
  session: "sessions/month-end.md", date: "2027-04-30", today: "Friday, April 30, 2027", data_folder: "data-month-end",
  model: "claude-sonnet-5-5", instructions: "newest",
  limits: { maxTurns: 80, maxCostUsd: 1, maxSeconds: 1800 },
  prices: { checked_on: "2027-04-30", input: 1, output: 1, cacheWrite: 1, cacheRead: 1 }, // made-up prices, for the tests only
  cache: true,
  summary: { beta: "compact-2026-01-12", type: "compact_20260112", trigger_tokens: 50000 },
};

export type Scripted = { content: Block[]; stop_reason?: string; usage?: Partial<BetaMessage["usage"]>; context_management?: unknown };

export const use = (id: string, name: string, input: unknown): Block => ({ type: "tool_use", id, name, input });
export const say = (text: string): Block => ({ type: "text", text });

/** A client that answers from a list, one response a request, and keeps every request it was sent. */
export function scriptedClient(responses: Scripted[]): { client: BetaMessagesClient; requests: BetaRequest[] } {
  const requests: BetaRequest[] = [];
  let n = 0;
  const client: BetaMessagesClient = { beta: { messages: { create: async (request) => {
    requests.push(structuredClone(request));
    const r = responses[n++];
    if (!r) throw new Error("the test's client has no more responses");
    return {
      id: `msg_test_${n}`, type: "message", role: "assistant", model: request.model, content: r.content,
      stop_reason: r.stop_reason ?? (r.content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn"), stop_sequence: null,
      usage: { input_tokens: 100, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, iterations: null, ...r.usage },
      context_management: r.context_management ?? null,
    } as unknown as BetaMessage;
  } } } };
  return { client, requests };
}

export const PAGE = JSON.stringify({ invoices: [{ invoice_number: "INV-8316", vendor_id: "V002", invoice_date: "2027-03-18", due_date: "2027-04-02", amount_cents: 38900 },
  { invoice_number: "INV-8317", vendor_id: "V004", invoice_date: "2027-03-05", due_date: "2027-04-19", amount_cents: 92000 }], total_count: 2, next_page: null });
export const NO_PO_LINE = JSON.stringify({ passages: [{ document: "Purchase order matching", file: "docs/policies/po-matching.md", section: "Purchase order matching", line: 9, line_end: 9, text: "An invoice with no PO is held until the buyer raises one.", similarity: 1 }], abstained: false, message: null });

/** The connector's answers for a two-invoice review, by tool name. */
export const runTool = async (name: string, input: unknown) => {
  const i = input as { invoice_number?: string };
  if (name === "list_open_invoices") return { ok: true, text: PAGE };
  if (name === "find_vendor") return { ok: true, text: JSON.stringify({ vendors: [{ vendor_id: "V002", vendor_name: "Buckeye Janitorial Supply", terms: "Net 15", bank_account_last4: "8226", note: "Monthly standing order for cleaning supplies." }] }) };
  if (name === "get_purchase_order") return i.invoice_number === "INV-8316" ? { ok: false, text: "No purchase order for INV-8316. Policy: an invoice with no PO is held until the buyer raises one." } : { ok: true, text: JSON.stringify({ po_number: "PO-7013", match: "matched" }) };
  if (name === "search_policy") return { ok: true, text: NO_PO_LINE };
  return { ok: false, text: `Tool ${name} is not allowed for this worker.` };
};

/** A two-invoice review in the session's own steps. `summaryAfterFirst` puts a summary block at the start of
 *  the turn that follows the first invoice. `lastReason` is the second problem's reason. */
export function twoInvoiceRun(o: { summaryAfterFirst?: string | null; reasons?: [string, string] } = {}): Scripted[] {
  const reasons = o.reasons ?? ["It has no purchase order (docs/policies/po-matching.md:9).", "It matches its purchase order."];
  const summary: Block[] = o.summaryAfterFirst === undefined ? [] : [{ type: "compaction", content: o.summaryAfterFirst, encrypted_content: null }];
  return [
    { content: [use("t1", "list_open_invoices", { vendor_id: null, due_on_or_before: null, page_size: 10, page: null })] },
    { content: [use("t2", "find_vendor", { vendor_id: "V002", name: null })] },
    { content: [use("t3", "get_purchase_order", { po_number: null, invoice_number: "INV-8316" })] },
    { content: [use("t4", "search_policy", { query: "invoice with no purchase order", limit: null })] },
    { content: [...summary, say("INV-8316: problem."), use("t5", "find_vendor", { vendor_id: "V004", name: null })],
      usage: summary.length ? { input_tokens: 40, iterations: [{ type: "compaction", input_tokens: 400, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }, { type: "message", input_tokens: 40, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }] as never } : {} },
    { content: [use("t6", "get_purchase_order", { po_number: null, invoice_number: "INV-8317" })] },
    { content: [use("t7", "search_policy", { query: "invoice matches its purchase order", limit: null })] },
    { content: [say("INV-8317: ok.\n\n```json\n" + JSON.stringify({ review: [{ invoice: "INV-8316", decision: "problem", reason: reasons[0] }, { invoice: "INV-8317", decision: "ok", reason: reasons[1] }] }) + "\n```")] },
  ];
}
