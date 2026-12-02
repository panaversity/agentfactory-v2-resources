// A long session on your own loop (Lab 26): Chapter 21's five steps, on the Messages API's beta path, with a
// summary by threshold switched on, and every request and response written to a trace.
//
// On Friday, April 30, 2027 it ran with the summary alone. Lab 26 added, each behind a setting in
// sessions/month-end.config.json, so a run can be made with or without it:
//   memory      Task 2: the memory tool, served by src/loop/memory.ts from one person's folder
//   clearing    Task 3: the API clears old tool results from what the model sees. Your own copy is never cut
//   summary.instructions_file   Task 4: the summary's instructions, in your words
//   find_vendor_fields          Task 4: "none" sends each find_vendor call with no fields, so it returns every
//                               field as on Friday, and the long AP notes fill the window to the summary's trigger
//   after_summary               Task 4: what puts the progress file back in the window after a summary
// A summary block that comes back with no content is recorded, and your own copy stays as it was.
// The whole conversation still goes with every request, and this file owns it (21.5).
import { readFileSync } from "node:fs";
import type Anthropic from "@anthropic-ai/sdk";
import { claudeTools, type RunTool } from "./tools.js";
import { RunMeter, type Limits, type Prices } from "./limits.js";
import type { Block, RunLine, TraceMessage, TurnLine, EndLine } from "./session-trace.js";
import { MEMORY_TOOL, memoryHandler, readMemoryFile, type MemoryOwner } from "./memory.js";

export type BetaMessage = Anthropic.Beta.Messages.BetaMessage;
export type BetaRequest = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

// Only the one method the session uses, so tests can pass a stand-in.
export interface BetaMessagesClient {
  beta: { messages: { create(request: BetaRequest): Promise<BetaMessage> } };
}

/** sessions/month-end.config.json: everything one session depends on, pinned (21.13). */
export type SessionConfig = {
  session: string; date: string; today: string; data_folder: string;
  model: string; instructions: string;
  limits: Limits;
  prices: Prices & { checked_on: string };
  cache: boolean;
  summary: { beta: string; type: "compact_20260112"; trigger_tokens: number; instructions_file?: string };
  /** Task 2. Whose folder /memories is, and the progress file's name in it. */
  memory?: MemoryOwner & { progress_file: string };
  /** Task 3. The clearing of old tool results. */
  clearing?: { beta: string; type: "clear_tool_uses_20250919"; trigger_tokens: number; keep_tool_uses: number; clear_at_least_tokens: number; exclude_tools: string[] };
  /** Task 4. "send_progress_file": when a summary block arrives, this loop adds the progress file's text to
   *  the next user turn. "none": nothing is added, and the instructions must tell the worker to view the file. */
  after_summary?: "send_progress_file" | "none";
  /** Task 4. "none": this loop removes `fields` from each find_vendor call before it runs, so the tool returns
   *  every field, as on Friday. "as_asked", or left out: the call runs as the model wrote it. */
  find_vendor_fields?: "as_asked" | "none";
};

export function loadSessionConfig(path = "sessions/month-end.config.json"): SessionConfig {
  return JSON.parse(readFileSync(path, "utf8")) as SessionConfig;
}

/** The scripted session: the request, word for word, and the steps that are the same each time. */
export function readSession(path: string): { request: string; steps: string } {
  const text = readFileSync(path, "utf8");
  const section = (name: string) => text.match(new RegExp(`^## ${name}\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, "m"))?.[1].trim();
  const request = section("The request")?.match(/^> (.+)$/m)?.[1];
  const steps = section("The steps");
  if (!request || !steps) throw new Error(`${path} needs "## The request" with one quoted line, and "## The steps".`);
  return { request, steps };
}

/** The first user message: the day, the request as it was asked, then the steps. */
export const firstMessage = (today: string, s: { request: string; steps: string }) => `Today is ${today}.\n\n${s.request}\n\n${s.steps}`;

/** Refuse to run with no prices: a cost cap on zero-priced tokens never stops anything (21.8). */
export function assertSessionPrices(c: SessionConfig): void {
  if (!c.prices.checked_on || [c.prices.input, c.prices.output, c.prices.cacheWrite, c.prices.cacheRead].every((p) => p === 0))
    throw new Error("Fill in prices in sessions/month-end.config.json from the pricing page for the pinned model, with the date in checked_on, first.");
}

export interface SessionOptions {
  client: BetaMessagesClient;
  config: SessionConfig;
  instructions: string;
  request: string; // Dave's sentence, for the run line
  firstMessage: string;
  runTool: RunTool;
  now?: () => number;
  memoryRoot?: string; // tests point the memory handler at a folder of their own
  summaryInstructions?: string; // the text of summary.instructions_file, read by the caller
}

export interface SessionResult {
  stop: string;
  answer: string;
  turns: number;
  costUsd: number;
  messages: TraceMessage[]; // your own copy: the whole conversation
  lines: (RunLine | TurnLine | EndLine)[]; // the trace
}

export const traceText = (lines: SessionResult["lines"]) => lines.map((l) => JSON.stringify(l)).join("\n") + "\n";

/** A tool call's input as this loop runs it. With find_vendor_fields "none", find_vendor goes with no fields. */
export function toolInput(c: SessionConfig, name: string, input: unknown): unknown {
  if (c.find_vendor_fields !== "none" || name !== "find_vendor" || typeof input !== "object" || input === null) return input;
  const { fields: _dropped, ...rest } = input as Record<string, unknown>;
  return rest;
}

/** The context settings of every request in the session. */
export function contextManagement(c: SessionConfig, summaryInstructions?: string): NonNullable<BetaRequest["context_management"]> {
  const edits: NonNullable<NonNullable<BetaRequest["context_management"]>["edits"]> = [];
  // The clearing comes first. One request may carry it together with the summary by threshold (26.8).
  if (c.clearing) edits.push({
    type: c.clearing.type, trigger: { type: "input_tokens", value: c.clearing.trigger_tokens },
    keep: { type: "tool_uses", value: c.clearing.keep_tool_uses },
    clear_at_least: { type: "input_tokens", value: c.clearing.clear_at_least_tokens },
    exclude_tools: c.clearing.exclude_tools, // the memory tool's results are never cleared
  });
  edits.push({ type: c.summary.type, trigger: { type: "input_tokens", value: c.summary.trigger_tokens }, ...(summaryInstructions ? { instructions: summaryInstructions } : {}) });
  return { edits };
}

export const sessionBetas = (c: SessionConfig) => [...(c.clearing ? [c.clearing.beta] : []), c.summary.beta];

export async function runSession(o: SessionOptions): Promise<SessionResult> {
  const c = o.config;
  const meter = new RunMeter(c.limits, c.prices, o.now);
  const memory = c.memory ? memoryHandler(c.memory, o.memoryRoot) : undefined;
  const tools: NonNullable<BetaRequest["tools"]> = [...claudeTools(), ...(memory ? [MEMORY_TOOL] : [])];
  const betas = sessionBetas(c);
  const context_management = contextManagement(c, o.summaryInstructions);
  const messages: TraceMessage[] = [{ role: "user", content: o.firstMessage }];
  const lines: SessionResult["lines"] = [{
    type: "run", session: c.session, recorded: true, scripted: false, note: "Written by src/loop/session.ts from a live run.",
    date: c.date, request: o.request, model: c.model, prices: c.prices, limits: c.limits, betas, context_management, system: o.instructions, tools,
  }];
  let answer = "";
  let sent = 0; // how many messages of your own copy the trace already holds
  const end = (stop: string, turns: number): SessionResult => {
    lines.push({ type: "end", stop, turns });
    return { stop, answer, turns, costUsd: meter.spent, messages, lines };
  };

  for (let turn = 1; ; turn++) {
    const limitStop = meter.beforeTurn(turn);
    if (limitStop) return end(limitStop, turn - 1);

    const request: BetaRequest = {
      model: c.model, max_tokens: 4096, system: o.instructions,
      messages: messages as BetaRequest["messages"],
      tools, tool_choice: { type: "auto" }, thinking: { type: "adaptive" },
      betas, context_management,
      ...(c.cache ? { cache_control: { type: "ephemeral" as const } } : {}),
    };
    const added = messages.slice(sent);
    sent = messages.length;
    const response = await o.client.beta.messages.create(request);
    const u = response.usage;
    meter.addUsage({ input: u.input_tokens, output: u.output_tokens, cacheWrite: u.cache_creation_input_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0 });
    // A summary is a model call of its own, and the top-level counts leave it out (26.2).
    for (const i of u.iterations ?? [])
      if (i.type === "compaction") meter.addUsage({ input: i.input_tokens, output: i.output_tokens, cacheWrite: i.cache_creation_input_tokens, cacheRead: i.cache_read_input_tokens });

    const content = response.content as unknown as Block[];
    const summary = content.find((b) => b.type === "compaction");
    // A summary block with no content: the summary did not arrive (26.4). Record it, and leave it out of
    // your own copy, which then stays as it was.
    const missing = summary !== undefined && (typeof summary.content !== "string" || !summary.content);
    lines.push({ type: "turn", turn, added, ...(missing ? { summary_missing: true } : {}), response: { content, stop_reason: response.stop_reason, usage: u as TurnLine["response"]["usage"], context_management: response.context_management as TurnLine["response"]["context_management"] } });
    // Keep everything else that came back, exactly as it came, a summary block included (21.5, 26.4).
    messages.push({ role: "assistant", content: missing ? content.filter((b) => b !== summary) : content });
    answer = content.flatMap((b) => (b.type === "text" ? [String(b.text)] : [])).join("");
    if (response.stop_reason !== "tool_use") return end(response.stop_reason ?? "unknown", turn);

    const results: Block[] = [];
    for (const block of content) {
      if (block.type !== "tool_use") continue;
      let outcome: { ok: boolean; text: string };
      try { outcome = block.name === MEMORY_TOOL.name && memory ? memory(block.input) : await o.runTool(String(block.name), toolInput(c, String(block.name), block.input)); }
      catch (error) { outcome = { ok: false, text: `The tool failed: ${error instanceof Error ? error.message : String(error)}` }; }
      results.push({ type: "tool_result", tool_use_id: block.id, content: outcome.text, is_error: !outcome.ok });
    }
    // Task 4: a summary just replaced the older turns. Put the progress file's text in the next user turn,
    // after the tool results, so the state of the work is in the window again without a tool call.
    if (summary && !missing && c.memory && c.after_summary === "send_progress_file") {
      const text = readMemoryFile(c.memory, c.memory.progress_file, o.memoryRoot);
      if (text !== null) results.push({ type: "text", text: `The progress file, /memories/${c.memory.progress_file}, as it stands now:\n\n${text}` });
    }
    messages.push({ role: "user", content: results });
  }
}
