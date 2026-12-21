// A long session's trace (Lab 26): what the session loop writes, and how to read it back with no model call.
//
// One JSON object a line:
//   run    first line: the session, its date, the model, the prices and the day they were read, the limits,
//          the context settings, the instructions and the tool definitions, each once
//   turn   one line a model call: the messages added to your own copy since the call before, and the
//          response whole, with every usage field and anything the API says it removed
//   end    last line: why the loop stopped
//
// A turn's request is the run line's instructions and tools, with every `added` message up to that turn.
// So the whole conversation is here once, and any request can be put together again.
// Nothing in this file sends a request.
import { readFileSync } from "node:fs";

export type Block = { type: string; [field: string]: unknown };
export type TraceMessage = { role: "user" | "assistant"; content: string | Block[] };
export type TracePrices = { input: number; output: number; cacheWrite: number; cacheRead: number; checked_on: string };
export type Usage = {
  input_tokens: number; output_tokens: number;
  cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null;
  /** With a summary by threshold on: one entry for each model call inside the request (26.2). */
  iterations?: ({ type: string; input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number })[] | null;
};
export type RunLine = {
  type: "run"; session: string;
  /** true only for a run a model made. A file written by a script says scripted: true, and SCRIPTED in its note. */
  recorded: boolean; scripted: boolean; note: string;
  date: string; request: string; model: string; prices: TracePrices;
  limits: { maxTurns: number; maxCostUsd: number; maxSeconds: number };
  betas: string[]; context_management: unknown; system: string; tools: unknown[];
};
export type TurnLine = {
  type: "turn"; turn: number; added: TraceMessage[];
  response: { content: Block[]; stop_reason: string | null; usage: Usage; context_management?: { applied_edits: Block[] } | null };
  /** Set by the loop when a summary block came back with no content (26.4). */
  summary_missing?: boolean;
};
export type EndLine = { type: "end"; stop: string; turns: number };
export type Trace = { run: RunLine; turns: TurnLine[]; end?: EndLine };

export class NoRecordedRun extends Error {}

export function parseTrace(text: string, name = "the trace"): Trace {
  const lines = text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as { type: string });
  const run = lines.find((l) => l.type === "run") as RunLine | undefined;
  if (!run) throw new NoRecordedRun(`${name} has no run line.`);
  return { run, turns: lines.filter((l) => l.type === "turn") as TurnLine[], end: lines.find((l) => l.type === "end") as EndLine | undefined };
}

export function loadTrace(path: string): Trace {
  let text: string;
  try { text = readFileSync(path, "utf8"); } catch { throw new NoRecordedRun(`No recorded run at ${path}.`); }
  return parseTrace(text, path);
}

const blocks = (m: TraceMessage): Block[] => (typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content);
const textOf = (content: Block[]) => content.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join("");

/** All three input fields of one usage, added up: they all count toward the window (26.2). */
export const inputTokens = (u: { input_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }) =>
  u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);

/** Your own copy of the conversation as it stood when turn `turn` was sent. */
export function ownCopy(trace: Trace, turn: number): TraceMessage[] {
  const out: TraceMessage[] = [];
  for (const t of trace.turns) {
    if (t.turn > turn) break;
    out.push(...t.added);
  }
  return out;
}

/** What the model was sent at turn `turn`: your own copy from the last summary block on. The API drops what
 *  comes before a summary block. Results a clearing replaced are still counted here at their full size,
 *  because the trace holds your copy, and the API does not say which results it cleared. */
export function windowAt(trace: Trace, turn: number): TraceMessage[] {
  const copy = ownCopy(trace, turn);
  for (let i = copy.length - 1; i >= 0; i--) {
    const at = blocks(copy[i]).findIndex((b) => b.type === "compaction" && typeof b.content === "string");
    if (at >= 0) return [{ role: copy[i].role, content: blocks(copy[i]).slice(at) }, ...copy.slice(i + 1)];
  }
  return copy;
}

export type Parts = { instructions: number; toolDefinitions: number; request: number; summary: number; toolResults: number; workersTurns: number };
export type TokensByPart = { turn: number; total: number; parts: Parts; byTool: Record<string, number> };

/** Tokens by part at one turn. The total is the turn's own usage, all three input fields added. The split
 *  is an ESTIMATE: each part gets the share of the total that its characters are of the request's
 *  characters. Only the API's token counter gives an exact split.
 *  A turn in which a summary was written shows the request as it was sent, before the summary: its total is
 *  the input of the summary's own model call, from usage.iterations. The turn after it shows what was left. */
export function tokensByPart(trace: Trace, turn: number): TokensByPart {
  const line = trace.turns.find((t) => t.turn === turn);
  if (!line) throw new Error(`The trace has no turn ${turn}.`);
  const chars: Parts = { instructions: trace.run.system.length, toolDefinitions: JSON.stringify(trace.run.tools).length, request: 0, summary: 0, toolResults: 0, workersTurns: 0 };
  const toolChars: Record<string, number> = {};
  const nameOf = new Map<string, string>();
  for (const m of ownCopy(trace, turn)) for (const b of blocks(m)) if (b.type === "tool_use") nameOf.set(String(b.id), String(b.name));
  const window = windowAt(trace, turn);
  window.forEach((m, i) => {
    for (const b of blocks(m)) {
      const size = typeof b.content === "string" ? b.content.length : JSON.stringify(b).length;
      if (b.type === "compaction") chars.summary += size;
      else if (b.type === "tool_result") {
        chars.toolResults += size;
        const tool = nameOf.get(String(b.tool_use_id)) ?? "unknown";
        toolChars[tool] = (toolChars[tool] ?? 0) + size;
      } else if (m.role === "user") chars.request += i === 0 || b.type === "text" ? String(b.text ?? "").length : size;
      else chars.workersTurns += b.type === "text" ? String(b.text ?? "").length : size;
    }
  });
  const all = Object.values(chars).reduce((a, b) => a + b, 0) || 1;
  const summaryCall = line.response.usage.iterations?.find((i) => i.type === "compaction");
  const total = inputTokens(summaryCall ?? line.response.usage);
  const share = (n: number) => Math.round((total * n) / all);
  return {
    turn, total,
    parts: { instructions: share(chars.instructions), toolDefinitions: share(chars.toolDefinitions), request: share(chars.request), summary: share(chars.summary), toolResults: share(chars.toolResults), workersTurns: share(chars.workersTurns) },
    byTool: Object.fromEntries(Object.entries(toolChars).map(([k, v]) => [k, share(v)])),
  };
}

export type Removal = { turn: number; kind: "summary" | "clearing"; before: number | null; after: number; detail: string };

/** Every event where something was removed from what the model sees: a summary block, or a clearing the
 *  API reports under context_management. */
export function removals(trace: Trace): Removal[] {
  const out: Removal[] = [];
  let previous: number | null = null;
  for (const t of trace.turns) {
    const after = inputTokens(t.response.usage);
    const summary = t.response.content.find((b) => b.type === "compaction");
    if (summary) {
      const own = t.response.usage.iterations?.find((i) => i.type === "compaction");
      out.push({ turn: t.turn, kind: "summary", before: own ? inputTokens(own) : previous, after,
        detail: typeof summary.content === "string" ? summary.content : "The summary block has no content: the summary did not arrive." });
    }
    for (const e of t.response.context_management?.applied_edits ?? [])
      out.push({ turn: t.turn, kind: "clearing", before: previous, after, detail: `${e.cleared_tool_uses} tool uses and ${e.cleared_input_tokens} input tokens cleared` });
    previous = after;
  }
  return out;
}

/** The run's cost from its own usage fields and the prices on its run line, with each summary's own cost
 *  apart. null when the run line holds no prices: a cost is never made up. */
export function costOf(trace: Trace): { totalUsd: number; summariesUsd: number } | null {
  const p = trace.run.prices;
  if (!p.checked_on || [p.input, p.output, p.cacheWrite, p.cacheRead].every((x) => x === 0)) return null;
  const usd = (u: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }) =>
    (u.input_tokens * p.input + u.output_tokens * p.output + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite + (u.cache_read_input_tokens ?? 0) * p.cacheRead) / 1_000_000;
  let total = 0, summaries = 0;
  for (const t of trace.turns) {
    total += usd(t.response.usage);
    // The top-level counts leave the summary's own model call out. It is under usage.iterations (26.2).
    for (const i of t.response.usage.iterations ?? []) if (i.type === "compaction") summaries += usd(i);
  }
  return { totalUsd: total + summaries, summariesUsd: summaries };
}

/** Any session event, in the shape src/hosted/check-triage.ts reads. `turn` is the model call it belongs to. */
export type TraceEvent = { type: string; turn: number; [field: string]: unknown };

/** The run as session events, so the portal's checks can read a run of your own loop. A call to one of the
 *  connector's tools becomes agent.mcp_tool_use with its agent.mcp_tool_result. Any other tool, such as the
 *  memory tool, becomes agent.tool_use and agent.tool_result. Each turn's text becomes an agent.message. */
export function toSessionEvents(trace: Trace): TraceEvent[] {
  const connector = new Set((trace.run.tools as { name?: string; type?: string }[]).filter((t) => !t.type || t.type === "custom").map((t) => String(t.name)));
  const nameOf = new Map<string, string>();
  const events: TraceEvent[] = [];
  for (const t of trace.turns) {
    for (const m of t.added) {
      if (m.role !== "user") continue;
      for (const b of blocks(m)) {
        if (b.type === "tool_result") {
          const mcp = connector.has(nameOf.get(String(b.tool_use_id)) ?? "");
          const content = typeof b.content === "string" ? [{ type: "text", text: b.content }] : b.content;
          events.push({ type: mcp ? "agent.mcp_tool_result" : "agent.tool_result", turn: t.turn - 1, [mcp ? "mcp_tool_use_id" : "tool_use_id"]: b.tool_use_id, content, is_error: b.is_error === true });
        } else if (b.type === "text") events.push({ type: "user.message", turn: t.turn, content: [b] });
      }
    }
    const text = textOf(t.response.content);
    for (const b of t.response.content) {
      if (b.type !== "tool_use") continue;
      nameOf.set(String(b.id), String(b.name));
      events.push({ type: connector.has(String(b.name)) ? "agent.mcp_tool_use" : "agent.tool_use", turn: t.turn, id: b.id, name: b.name, input: b.input });
    }
    if (text) events.push({ type: "agent.message", turn: t.turn, content: [{ type: "text", text }] });
  }
  return events;
}

export type ReviewEntry = { invoice: string; decision: string; reason: string };

/** The review in a text: the last ```json block, or else the text from its first { to its last }, holding
 *  {"review":[{"invoice","decision","reason"}]} as sessions/month-end.md asks. undefined when there is none. */
export function readReview(text: string): ReviewEntry[] | undefined {
  const fenced = [...text.matchAll(/```json\s*\n([\s\S]*?)```/g)].at(-1)?.[1];
  const open = text.indexOf("{"), close = text.lastIndexOf("}");
  const candidate = fenced ?? (open >= 0 && close > open ? text.slice(open, close + 1) : undefined);
  if (candidate === undefined) return undefined;
  try {
    const value = JSON.parse(candidate) as { review?: unknown };
    if (!Array.isArray(value.review)) return undefined;
    return value.review.map((e) => ({ invoice: String((e as ReviewEntry).invoice ?? ""), decision: String((e as ReviewEntry).decision ?? ""), reason: String((e as ReviewEntry).reason ?? "") }));
  } catch { return undefined; }
}

/** The policy lines written in a text as (file.md:N), such as (docs/policies/po-matching.md:9). */
export const policyLines = (text: string): string[] =>
  [...text.matchAll(/\(((?:[a-z0-9_-]+\/)*[a-z0-9-]+\.md:\d+)\)/gi)].map((m) => m[1]);

/** The turn at which the worker decided each invoice: the model call that came after the invoice's first
 *  search_policy result. sessions/month-end.md fixes the order of the calls, so get_purchase_order names
 *  the invoice and the search_policy that follows is its last lookup. */
export function decidedAt(events: readonly TraceEvent[]): Map<string, number> {
  const out = new Map<string, number>();
  let current: string | undefined;
  for (const e of events) {
    if (e.type !== "agent.mcp_tool_use") continue;
    const input = (e.input ?? {}) as { invoice_number?: unknown };
    if (e.name === "get_purchase_order" && typeof input.invoice_number === "string") current = input.invoice_number;
    else if (e.name === "search_policy" && current && !out.has(current)) out.set(current, e.turn + 1);
  }
  return out;
}

/** The open invoices the run's list_open_invoices calls returned, every page, each once, in order. */
export function openInvoices(events: readonly TraceEvent[]): string[] {
  const toolOf = new Map<string, string>();
  for (const e of events) if (e.type === "agent.mcp_tool_use") toolOf.set(String(e.id), String(e.name));
  const out: string[] = [];
  for (const e of events) {
    if (e.type !== "agent.mcp_tool_result" || e.is_error || toolOf.get(String(e.mcp_tool_use_id)) !== "list_open_invoices") continue;
    try {
      const value = JSON.parse(textOf(e.content as Block[])) as { invoices?: { invoice_number: string }[] };
      for (const row of value.invoices ?? []) if (!out.includes(row.invoice_number)) out.push(row.invoice_number);
    } catch { /* a result that is not JSON lists nothing */ }
  }
  return out;
}

/** What the setup step shows: the request, the turns, the open invoices, the cost and the review. */
export function replaySummary(trace: Trace): string {
  const events = toSessionEvents(trace);
  const last = events.filter((e) => e.type === "agent.message").at(-1);
  const review = last ? readReview(textOf(last.content as Block[])) : undefined;
  const cost = costOf(trace);
  const entry = (e: ReviewEntry | undefined) => (e ? `${e.invoice}: ${e.decision}. ${e.reason}` : "(none)");
  return [
    trace.run.scripted ? `SCRIPTED, NOT RECORDED. ${trace.run.note.replace(/^SCRIPTED, NOT RECORDED\. /, "")}` : trace.run.recorded ? `Recorded run. ${trace.run.note}` : `Not a recorded run. ${trace.run.note}`,
    `Session: ${trace.run.session}, set on ${trace.run.date}, model ${trace.run.model}`,
    `The request, word for word: "${trace.run.request}"`,
    `Turns: ${trace.turns.length}${trace.end ? `, stopped on ${trace.end.stop}` : ""}`,
    `Open invoices: ${openInvoices(events).length}`,
    cost ? `Cost: $${cost.totalUsd.toFixed(4)} of a $${trace.run.limits.maxCostUsd.toFixed(2)} budget (prices read on ${trace.run.prices.checked_on})` : "Cost: not known. The run line holds no prices.",
    review ? `The review: ${review.length} entries` : "The review: the last message holds no review as JSON.",
    `  first: ${entry(review?.[0])}`,
    `  last:  ${entry(review?.at(-1))}`,
  ].join("\n");
}
