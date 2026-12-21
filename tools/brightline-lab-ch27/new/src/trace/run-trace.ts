// A run as spans (Lab 27): one line for each call, so you can read who decided each step.
//
// One JSON object a line:
//   run    first line: which build ran, the session, its date, the company, the request word for word,
//          the model, the prices and the day they were read, and the limits. A limit nobody set is null
//   span   one line a call, in the order the calls were made:
//            user      a message an agent was given: the first message, or the brief a subagent received
//            model     one call to the model, with what came back
//            tool      one call to a tool, with its input and its result
//            subagent  the parent's call that started a subagent: its input holds the brief, its output the report
//          started_by says who decided the call: "code" (a line of your code), "model" (a tool call the
//          model chose) or "harness" (the SDK's own loop sent the next request).
//          parent is the id of the parent's call that started the subagent a span ran inside, or null.
//   end    last line: why the run stopped, whether a limit stopped it, the turns, the cost and the answer
//
// Unlike Chapter 21's --trace, a span here keeps its input and its output. The audit need asks for
// "which steps ran, in what order and on which values", so the values are in the record.
// Nothing in this file sends a request.
import { readFileSync } from "node:fs";
import { NoRecordedRun } from "../loop/session-trace.ts";

export const FORMAT = "run-trace/1";
export type Build = "sdk-worker" | "workflow" | "orchestrator" | "port";
export type RunPrices = { checked_on: string; input: number; output: number; cacheWrite: number; cacheRead: number };
export type RunLimits = { maxTurns: number | null; maxCostUsd: number | null; maxSeconds: number | null };
export type RunHead = {
  type: "run"; format: typeof FORMAT; build: Build; session: string;
  /** true only for a run a model made. A file written by a script says scripted: true, and SCRIPTED in its note. */
  recorded: boolean; scripted: boolean; note: string;
  date: string; company: string; request: string; model: string; prices: RunPrices; limits: RunLimits;
  /** Anything else the build fixed before the run, such as its subagents and their tools. */
  settings: Record<string, unknown>;
};
export type SpanUsage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
export type Span = {
  type: "span"; n: number; kind: "user" | "model" | "tool" | "subagent"; name: string; id: string;
  started_by: "code" | "model" | "harness"; parent: string | null;
  /** The step of docs/architecture.md this call belongs to, when the build's code knows it. */
  step?: string; invoice?: string | null;
  input: unknown; output: unknown; ok: boolean;
  stop_reason?: string | null; usage?: SpanUsage; ms?: number;
};
export type RunEnd = { type: "end"; stop: string; limit_stop: boolean; turns: number; cost_usd: number | null; answer: string };
export type RunTrace = { run: RunHead; spans: Span[]; end?: RunEnd };

/** The connector's four tools. A call to one of them is evidence the review check reads. */
export const CONNECTOR_TOOLS = ["find_vendor", "list_open_invoices", "get_purchase_order", "search_policy"];
/** The stops that mean a limit ended the run, and not the model (22.6). */
export const LIMIT_STOPS = ["turn_limit", "cost_cap", "time_limit", "error_max_turns", "error_max_budget_usd", "max_turns"];
export const shortName = (tool: string) => tool.split("__").pop() ?? tool;

/** True when the file's first line is a run line of this format. A long session's trace (Lab 26) is not. */
export function isRunTrace(path: string): boolean {
  let first: string;
  try { first = readFileSync(path, "utf8").split("\n", 1)[0]; } catch { return false; }
  try { return (JSON.parse(first) as { format?: string }).format === FORMAT; } catch { return false; }
}

export function parseRunTrace(text: string, name = "the trace"): RunTrace {
  const lines = text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as { type: string });
  const run = lines.find((l) => l.type === "run") as RunHead | undefined;
  if (!run || run.format !== FORMAT) throw new NoRecordedRun(`${name} has no run line of the format ${FORMAT}.`);
  return { run, spans: lines.filter((l) => l.type === "span") as Span[], end: lines.find((l) => l.type === "end") as RunEnd | undefined };
}

export function loadRunTrace(path: string): RunTrace {
  let text: string;
  try { text = readFileSync(path, "utf8"); } catch { throw new NoRecordedRun(`No recorded run at ${path}.`); }
  return parseRunTrace(text, path);
}

export const runTraceText = (t: RunTrace) => [t.run, ...t.spans, ...(t.end ? [t.end] : [])].map((l) => JSON.stringify(l)).join("\n") + "\n";

type NewSpan = Omit<Span, "type" | "n">;

/** Writes a run's lines as the run goes. Your workflow calls tool() and model() around each call it makes. */
export class RunRecorder {
  readonly spans: Span[] = [];
  end: RunEnd | undefined;
  readonly run: RunHead;
  private readonly clock: () => number;

  constructor(head: Omit<RunHead, "type" | "format">, clock: () => number = Date.now) {
    this.run = { type: "run", format: FORMAT, ...head };
    this.clock = clock;
  }

  add(span: NewSpan): Span {
    const line: Span = { type: "span", n: this.spans.length + 1, ...span };
    this.spans.push(line);
    return line;
  }

  /** One call to a tool that your code started. The span is written whether the call passes or fails. */
  async tool<T extends { ok: boolean; text: string }>(about: { step: string; invoice?: string | null; name: string; input: unknown; started_by?: Span["started_by"]; id?: string }, work: () => Promise<T>): Promise<T> {
    const at = this.clock();
    let outcome: { ok: boolean; text: string } = { ok: false, text: "The call did not return." };
    try { const r = await work(); outcome = r; return r; }
    catch (error) { outcome = { ok: false, text: `The tool failed: ${error instanceof Error ? error.message : String(error)}` }; throw error; }
    finally {
      this.add({ kind: "tool", name: about.name, id: about.id ?? `call_${this.spans.length + 1}`, started_by: about.started_by ?? "code", parent: null,
        step: about.step, invoice: about.invoice ?? null, input: about.input, output: outcome.text, ok: outcome.ok, ms: this.clock() - at });
    }
  }

  /** One call to the model that your code started. `input` is the request as it was sent. */
  async model<T extends { id?: string; content: unknown; stop_reason?: string | null; usage?: SpanUsage }>(about: { step: string; invoice?: string | null; model: string; input: unknown }, work: () => Promise<T>): Promise<T> {
    const at = this.clock();
    let got: T | undefined;
    try { got = await work(); return got; }
    finally {
      this.add({ kind: "model", name: about.model, id: got?.id ?? `model_${this.spans.length + 1}`, started_by: "code", parent: null, step: about.step, invoice: about.invoice ?? null,
        input: about.input, output: got?.content ?? null, ok: got !== undefined, stop_reason: got?.stop_reason ?? null, usage: got?.usage, ms: this.clock() - at });
    }
  }

  finish(end: Omit<RunEnd, "type" | "limit_stop">): RunEnd {
    this.end = { type: "end", limit_stop: LIMIT_STOPS.includes(end.stop), ...end };
    return this.end;
  }

  trace(): RunTrace { return { run: this.run, spans: this.spans, end: this.end }; }
  text(): string { return runTraceText(this.trace()); }
}

type Block = { type: string; [field: string]: unknown };
const blocksOf = (content: unknown): Block[] => (typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? (content as Block[]) : []);
const textOf = (content: unknown): string => blocksOf(content).filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join("");
const resultText = (content: unknown): string => (typeof content === "string" ? content : textOf(content));

/** A message the Claude Agent SDK streams, as far as the recorder reads it. */
export type SdkMessageLike = {
  type: string; subtype?: string; parent_tool_use_id?: string | null;
  message?: { id?: string; content?: unknown; stop_reason?: string | null; usage?: SpanUsage };
  num_turns?: number; total_cost_usd?: number; result?: string;
};

/** Turns the messages the Claude Agent SDK streams into the same lines. The harness sends the requests,
 *  so a model span here has no input: the SDK does not hand your code the request it sent. What a
 *  subagent was given is the "user" span that carries its parent's call id. */
export class SdkRecorder extends RunRecorder {
  private readonly open = new Map<string, Span>();

  take(m: SdkMessageLike): void {
    const parent = m.parent_tool_use_id ?? null;
    if (m.type === "assistant" && m.message) {
      const content = blocksOf(m.message.content);
      const last = this.spans.at(-1);
      // While a response streams, the SDK sends one message for each block, all with one message id.
      if (last && last.kind === "model" && m.message.id && last.id === m.message.id && last.parent === parent) {
        (last.output as Block[]).push(...content);
        last.stop_reason = m.message.stop_reason ?? last.stop_reason;
        last.usage = m.message.usage ?? last.usage;
      } else {
        this.add({ kind: "model", name: this.run.model, id: m.message.id ?? `model_${this.spans.length + 1}`, started_by: "harness", parent, input: null,
          output: [...content], ok: true, stop_reason: m.message.stop_reason ?? null, usage: m.message.usage });
      }
      for (const b of content) {
        if (b.type !== "tool_use") continue;
        const starts = b.name === "Agent" || b.name === "Task"; // the tool that starts a subagent, under either name
        const input = (b.input ?? {}) as { subagent_type?: unknown; invoice_number?: unknown };
        const span = this.add({ kind: starts ? "subagent" : "tool", name: starts ? String(input.subagent_type ?? "unnamed") : String(b.name), id: String(b.id), started_by: "model", parent,
          invoice: typeof input.invoice_number === "string" ? input.invoice_number : null, input: b.input, output: null, ok: true });
        this.open.set(span.id, span);
      }
    } else if (m.type === "user" && m.message) {
      for (const b of blocksOf(m.message.content)) {
        if (b.type === "tool_result") {
          const span = this.open.get(String(b.tool_use_id));
          if (span) { span.output = resultText(b.content); span.ok = b.is_error !== true; this.open.delete(span.id); }
        } else if (b.type === "text") {
          this.add({ kind: "user", name: "user", id: `user_${this.spans.length + 1}`, started_by: parent ? "model" : "code", parent, input: String(b.text ?? ""), output: null, ok: true });
        }
      }
    } else if (m.type === "result") {
      this.finish({ stop: String(m.subtype ?? "unknown"), turns: m.num_turns ?? 0, cost_usd: m.total_cost_usd ?? null, answer: m.subtype === "success" ? String(m.result ?? "") : "" });
    }
  }
}

/** Any session event, in the shape src/hosted/check-triage.ts reads. `turn` is the span's number. */
export type RunEvent = { type: string; turn: number; [field: string]: unknown };

/** The run as session events, so the review check reads any build's run the same way. A subagent's tool
 *  calls count: the check must find a policy line where the search ran, which may be inside a subagent (27.4).
 *  The last agent.message is the run's answer. */
export function toRunEvents(t: RunTrace): RunEvent[] {
  const events: RunEvent[] = [];
  for (const s of t.spans) {
    if (s.kind === "user" && s.parent === null) events.push({ type: "user.message", turn: s.n, content: [{ type: "text", text: String(s.input) }] });
    else if (s.kind === "tool") {
      const name = shortName(s.name);
      const mcp = CONNECTOR_TOOLS.includes(name);
      events.push({ type: mcp ? "agent.mcp_tool_use" : "agent.tool_use", turn: s.n, id: s.id, name, input: s.input });
      if (s.output !== null) events.push({ type: mcp ? "agent.mcp_tool_result" : "agent.tool_result", turn: s.n, [mcp ? "mcp_tool_use_id" : "tool_use_id"]: s.id, is_error: !s.ok, content: [{ type: "text", text: String(s.output) }] });
    } else if (s.kind === "model" && s.parent === null) {
      const text = textOf(s.output);
      if (text) events.push({ type: "agent.message", turn: s.n, content: [{ type: "text", text }] });
    }
  }
  if (t.end?.answer) events.push({ type: "agent.message", turn: t.spans.length + 1, content: [{ type: "text", text: t.end.answer }] });
  return events;
}

const short = (value: unknown, width: number) => { const s = typeof value === "string" ? value : JSON.stringify(value) ?? ""; return s.length > width ? `${s.slice(0, width - 1)}…` : s; };

/** The spans as a table, one row a call: who started it, inside which subagent, and on which values. */
export function spanTable(t: RunTrace, o: { withEnd?: boolean; width?: number } = {}): string {
  const width = o.width ?? 110;
  const rows = t.spans.map((s) => {
    const what = s.kind === "model" ? `model ${s.name}${s.stop_reason ? ` -> ${s.stop_reason}` : ""}` : s.kind === "subagent" ? `start subagent ${s.name}` : s.kind === "user" ? (s.parent ? "the brief, as the subagent received it" : "the first message") : `tool ${shortName(s.name)}`;
    const shown = s.kind === "model" ? "" : short(s.input, width);
    return `${String(s.n).padStart(4)}  ${s.started_by.padEnd(7)} ${(s.parent ?? "-").padEnd(14)} ${(s.invoice ?? "").padEnd(9)} ${what.padEnd(34)} ${s.ok ? "" : "ERROR "}${shown}`;
  });
  const head = `   n  started inside         invoice   call                               input`;
  const end = o.withEnd === false ? [] : [t.end ? `end: ${t.end.stop}${t.end.limit_stop ? " (a limit stop)" : ""}, ${t.end.turns} turns` : "end: the file has no end line. Nothing stopped the run in this record."];
  return [head, ...rows, ...end].join("\n");
}

/** Every call that repeats the call before it: the same tool with the same input, counted. */
export function repeats(t: RunTrace): { name: string; input: string; times: number; first: number }[] {
  const out: { name: string; input: string; times: number; first: number }[] = [];
  let last: { key: string; row: { name: string; input: string; times: number; first: number } } | undefined;
  for (const s of t.spans) {
    if (s.kind !== "tool") continue;
    const key = `${s.parent}|${s.name}|${JSON.stringify(s.input)}`;
    if (last && last.key === key) { last.row.times++; continue; }
    const row = { name: shortName(s.name), input: JSON.stringify(s.input), times: 1, first: s.n };
    last = { key, row };
    out.push(row);
  }
  return out.filter((r) => r.times > 1);
}

/** What a subagent was given when it started: every "user" span that carries its parent's call id, before
 *  its first model call. With isolation, that is the brief and nothing else (26.5, 27.6). */
export function firstRequestOf(t: RunTrace, parentCallId: string): { brief: unknown; received: string[] } {
  const start = t.spans.find((s) => s.kind === "subagent" && s.id === parentCallId);
  const received: string[] = [];
  for (const s of t.spans) {
    if (s.parent !== parentCallId) continue;
    if (s.kind === "model") break;
    if (s.kind === "user") received.push(String(s.input));
  }
  return { brief: (start?.input as { prompt?: unknown } | undefined)?.prompt ?? null, received };
}

/** The cost from the spans' own usage and the run line's prices. null when the run line holds no prices. */
export function costOfRun(t: RunTrace): number | null {
  if (t.end?.cost_usd !== null && t.end?.cost_usd !== undefined) return t.end.cost_usd;
  const p = t.run.prices;
  if (!p.checked_on || [p.input, p.output, p.cacheWrite, p.cacheRead].every((x) => x === 0)) return null;
  let usd = 0;
  for (const s of t.spans) if (s.usage) usd += (s.usage.input_tokens * p.input + s.usage.output_tokens * p.output + (s.usage.cache_creation_input_tokens ?? 0) * p.cacheWrite + (s.usage.cache_read_input_tokens ?? 0) * p.cacheRead) / 1_000_000;
  return usd;
}

/** The open invoices the run's list_open_invoices calls returned, every page, each once, in order. */
export function openInvoicesOf(t: RunTrace): string[] {
  const out: string[] = [];
  for (const s of t.spans) {
    if (s.kind !== "tool" || !s.ok || shortName(s.name) !== "list_open_invoices") continue;
    try { for (const row of (JSON.parse(String(s.output)) as { invoices?: { invoice_number: string }[] }).invoices ?? []) if (!out.includes(row.invoice_number)) out.push(row.invoice_number); }
    catch { /* a result that is not JSON lists nothing */ }
  }
  return out;
}

/** What the setup step shows: the request, the turns, the open invoices, the cost, and how the run ended. */
export function runSummary(t: RunTrace): string {
  const cost = costOfRun(t);
  const by = (who: Span["started_by"]) => t.spans.filter((s) => (s.kind === "tool" || s.kind === "subagent") && s.started_by === who).length;
  const budget = t.run.limits.maxCostUsd === null ? "no budget was set" : `a $${t.run.limits.maxCostUsd.toFixed(2)} budget`;
  return [
    t.run.scripted ? `SCRIPTED, NOT RECORDED. ${t.run.note.replace(/^SCRIPTED, NOT RECORDED\. /, "")}` : t.run.recorded ? `Recorded run. ${t.run.note}` : `Not a recorded run. ${t.run.note}`,
    `Build: ${t.run.build}. Session: ${t.run.session}, set on ${t.run.date}, for ${t.run.company}, model ${t.run.model}`,
    `The request, word for word: "${t.run.request}"`,
    `Turns: ${t.end?.turns ?? t.spans.filter((s) => s.kind === "model" && s.parent === null).length}${t.end ? `, stopped on ${t.end.stop}${t.end.limit_stop ? " (a limit stop)" : ""}` : ", and the file has no end line"}`,
    `Limits: turns ${t.run.limits.maxTurns ?? "not set"}, budget ${t.run.limits.maxCostUsd === null ? "not set" : `$${t.run.limits.maxCostUsd.toFixed(2)}`}, seconds ${t.run.limits.maxSeconds ?? "not set"}`,
    `Calls: ${by("code")} started by code, ${by("model")} chosen by the model, ${t.spans.filter((s) => s.kind === "subagent").length} of them starting a subagent`,
    `Open invoices: ${openInvoicesOf(t).length}`,
    cost === null ? "Cost: not known. The run line holds no prices." : `Cost: $${cost.toFixed(4)} of ${budget}${t.run.prices.checked_on ? ` (prices read on ${t.run.prices.checked_on})` : ""}`,
  ].join("\n");
}
