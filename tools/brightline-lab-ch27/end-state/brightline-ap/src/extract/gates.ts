// The three gates (Lab 25, Task 4; 25.9 and 25.10). This file is the only way an extracted invoice reaches
// the due-date code. Every answer passes, in order:
//
//   1. the stop reason   read first, before anything is parsed
//   2. the schema        the text is parsed, and checked against the full schema, ranges excluded
//   3. the values        validate.ts: the ranges, the total, the vendor, the purchase order, the terms
//
// An answer that fails a gate is `needs_review`, with the gate's name and the reason in plain words, for
// Ana Morales. It is never passed on as done, and the due-date code never sees it.
//
// `decide` is the whole decision, for one response, and it calls nothing. Two small drivers use it:
// `runGates` sends each request to a client, live, and `replayGates` reads the responses of a recorded
// exchange, with no model and no key. So a replay is judged by the same lines as a live answer.
// It imports nothing from Node, so the portal's Worker can use it.
import { dueDate as realDueDate } from "./due-date.ts";
import { calledGetInvoice, getInvoiceResult, GET_INVOICE_TOOL, type Block, type ToolUse, type Turn } from "./get-invoice.ts";
import { lastJsonValue, schemaProblems, withListSpelling, type JsonSchema } from "./json-schema.ts";
import { validate, type AcceptedInvoice, type ExtractedInvoice, type Tables } from "./validate.ts";

export type Gate = "stop reason" | "schema" | "values";
export type GateResult =
  | { status: "ok"; fields: AcceptedInvoice; dueDate: string }
  | { status: "needs_review"; gate: Gate; reason: string };

/** What the code sends: the Messages API's request, in the parts this step uses. */
export type ExtractionRequest = {
  model: string; max_tokens: number; system: string; messages: Turn[];
  tools: readonly unknown[]; tool_choice: { type: "auto" }; output_config: unknown;
};
/** What comes back, in the parts the gates read. */
export type ApiResponse = { content: Block[]; stop_reason: string | null; model?: string; usage?: unknown };
/** The part of the Messages API this step uses. The pinned SDK's client fits it, and so does a fake. */
export type MessagesClient = { messages: { create(request: ExtractionRequest): PromiseLike<ApiResponse> } };

export type GateDeps = {
  /** The full schema, ranges included (schemas/invoice-extraction.schema.json). */
  schema: JsonSchema;
  /** Brightline's records, for the value checks. */
  tables: Tables;
  /** The one invoice this exchange reads. get_invoice returns its text, and no other. */
  invoice: { ref: string; text: string };
  /** The due-date code. A test passes its own, to prove it was never called. */
  dueDate?: (invoiceDate: string, terms: string) => string;
};

/** How far the exchange has come. The drivers keep it between responses. */
export type GateState = { request: ExtractionRequest; raisedLimit: boolean; toolRounds: number; valueRounds: number; sentBack: string[] };
export type Step =
  | { kind: "done"; result: GateResult }
  | { kind: "send"; why: "the tool's result" | "a higher token limit" | "a failed value check"; state: GateState };

/** A cut answer is asked for once more, with this many times the token limit. */
export const HIGHER_LIMIT_FACTOR = 2;
/** A failed value check goes back at most twice: the round limit of Lab 23, Task 18. */
export const MAX_VALUE_ROUNDS = 2;
/** The model asks for the invoice once. A second round is allowed for a call that named the wrong invoice. */
export const MAX_TOOL_ROUNDS = 2;

const held = (gate: Gate, reason: string): Step => ({ kind: "done", result: { status: "needs_review", gate, reason } });
export const startState = (request: ExtractionRequest): GateState => ({ request, raisedLimit: false, toolRounds: 0, valueRounds: 0, sentBack: [] });

/** One response, one decision: the answer goes on, it goes to Ana, or one more request is sent. */
export function decide(state: GateState, response: ApiResponse, deps: GateDeps): Step {
  // Gate 1: the stop reason, before anything is parsed. Nothing above this line reads the content.
  const stop = response.stop_reason;
  if (stop === "refusal") return held("stop reason", "The model declined to answer (stop reason refusal). Its content was not read, and the request was not sent again.");
  if (stop === "tool_use") {
    // Not an answer yet: the model is asking for get_invoice. Run it, return its result and call again.
    const calls = response.content.filter((b): b is ToolUse => b.type === "tool_use" && typeof b.id === "string" && typeof b.name === "string");
    if (!calls.length || calls.some((c) => c.name !== GET_INVOICE_TOOL.name)) return held("stop reason", "The model asked for a tool this step does not offer.");
    if (state.toolRounds >= MAX_TOOL_ROUNDS) return held("stop reason", `The model asked for get_invoice more than ${MAX_TOOL_ROUNDS} times, and gave no answer.`);
    const messages: Turn[] = [...state.request.messages, { role: "assistant", content: response.content }, { role: "user", content: calls.map((c) => getInvoiceResult(c, deps.invoice)) }];
    return { kind: "send", why: "the tool's result", state: { ...state, toolRounds: state.toolRounds + 1, request: { ...state.request, messages } } };
  }
  if (stop === "max_tokens") {
    // The answer was cut. It is failed even if its text parses: the stop reason is the only sign that more was coming.
    if (state.raisedLimit) return held("stop reason", "The answer was cut at the token limit twice (stop reason max_tokens), the second time with a higher limit.");
    return { kind: "send", why: "a higher token limit", state: { ...state, raisedLimit: true, request: { ...state.request, max_tokens: state.request.max_tokens * HIGHER_LIMIT_FACTOR } } };
  }
  if (stop === "model_context_window_exceeded") return held("stop reason", "The answer was cut because the model's context window is full (stop reason model_context_window_exceeded). A higher output limit cannot help, so nothing was sent again.");
  if (stop !== "end_turn") return held("stop reason", `The model stopped with "${String(stop)}", which this step never asks for.`);
  if (!calledGetInvoice(state.request.messages)) return held("stop reason", "The answer came with no get_invoice call before it, so the model did not read the invoice.");

  // Gate 2: the schema. Read only the text blocks, find the JSON value, and check its shape.
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  const found = lastJsonValue(text);
  if (found === undefined) return held("schema", `The answer holds no JSON value. The model wrote: ${JSON.stringify(text.slice(0, 500))}`);
  const value = withListSpelling(deps.schema, found);
  const shape = schemaProblems(deps.schema, value, "shape");
  if (shape.length) return held("schema", `The answer does not match the schema: ${shape.join("; ")}.`);
  const answer = value as ExtractedInvoice;

  // Gate 3: the values.
  const checked = validate(answer, deps.tables, deps.schema);
  if (checked.status === "ok") {
    const fields = answer as AcceptedInvoice;
    return { kind: "done", result: { status: "ok", fields, dueDate: (deps.dueDate ?? realDueDate)(fields.invoiceDate, fields.terms) } };
  }
  // Send a failure back only when the invoice can settle it: the total, or a vendor or a purchase order that
  // is not in the tables. Never a range, and never terms of "other". For a vendor or a purchase order, stop as
  // soon as the same value comes back. After the second failed round, the invoice goes to Ana.
  const repeats = checked.failures.some((f) => f.value !== undefined && state.sentBack.includes(`${f.check}:${f.value}`));
  if (checked.failures.some((f) => !f.sendBack) || repeats || state.valueRounds >= MAX_VALUE_ROUNDS) return held("values", checked.reason);
  const messages: Turn[] = [...state.request.messages, { role: "assistant", content: response.content },
    { role: "user", content: `A check in code refused your answer: ${checked.reason} Read the invoice's own numbers again, and answer again.` }];
  const sentBack = [...state.sentBack, ...checked.failures.filter((f) => f.value !== undefined).map((f) => `${f.check}:${f.value}`)];
  return { kind: "send", why: "a failed value check", state: { ...state, valueRounds: state.valueRounds + 1, sentBack, request: { ...state.request, messages } } };
}

export type Exchange = { result: GateResult; requests: ExtractionRequest[]; responses: ApiResponse[] };

/** Live: sends the request, and each request the gates ask for, until the answer goes on or goes to Ana. */
export async function runGates(client: MessagesClient, request: ExtractionRequest, deps: GateDeps): Promise<Exchange> {
  let state = startState(request);
  const requests: ExtractionRequest[] = [], responses: ApiResponse[] = [];
  for (;;) {
    requests.push(state.request);
    const response = await client.messages.create(state.request);
    responses.push(response);
    const step = decide(state, response, deps);
    if (step.kind === "done") return { result: step.result, requests, responses };
    state = step.state;
  }
}

/** Replay: the same gates on the responses of a recorded exchange, in order, with no model and no key. */
export function replayGates(recorded: readonly ApiResponse[], request: ExtractionRequest, deps: GateDeps): Exchange {
  let state = startState(request);
  const requests: ExtractionRequest[] = [], responses: ApiResponse[] = [];
  for (const response of recorded) {
    requests.push(state.request);
    responses.push(response);
    const step = decide(state, response, deps);
    if (step.kind === "done") {
      if (responses.length < recorded.length) return { result: { status: "needs_review", gate: "stop reason", reason: `The recorded exchange holds ${recorded.length} responses, and the gates were done after ${responses.length}.` }, requests, responses };
      return { result: step.result, requests, responses };
    }
    state = step.state;
  }
  return { result: { status: "needs_review", gate: "stop reason", reason: "The recorded exchange ends before the gates are done: the code would have sent one more request." }, requests, responses };
}

export type GateCount = { passed: number; stopped: Record<Gate, { invoice: string; reason: string }[]> };

/** The count by gate, for the morning report: every invoice in exactly one row, passed or the first gate that
 *  stopped it. A result holds one gate only, the first, so no invoice can be counted twice. */
export function countByGate(results: readonly { invoice: string; result: GateResult }[]): GateCount {
  const count: GateCount = { passed: 0, stopped: { "stop reason": [], schema: [], values: [] } };
  for (const { invoice, result } of results) {
    if (result.status === "ok") count.passed += 1;
    else count.stopped[result.gate].push({ invoice, reason: result.reason });
  }
  return count;
}
