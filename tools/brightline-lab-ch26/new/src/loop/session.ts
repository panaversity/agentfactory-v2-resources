// A long session on your own loop (Lab 26): Chapter 21's five steps, on the Messages API's beta path, with a
// summary by threshold switched on, and every request and response written to a trace.
//
// This is the loop as it ran on Friday, April 30, 2027. It has no memory tool, no clearing of old tool
// results and no summary instructions of its own: you add those in Lab 26, Tasks 2 to 4.
// The whole conversation still goes with every request, and this file owns it (21.5).
import { readFileSync } from "node:fs";
import type Anthropic from "@anthropic-ai/sdk";
import { claudeTools, type RunTool } from "./tools.js";
import { RunMeter, type Limits, type Prices } from "./limits.js";
import type { Block, RunLine, TraceMessage, TurnLine, EndLine } from "./session-trace.js";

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
  summary: { beta: string; type: "compact_20260112"; trigger_tokens: number };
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

/** The context settings of every request in the session. */
export function contextManagement(c: SessionConfig): NonNullable<BetaRequest["context_management"]> {
  return { edits: [{ type: c.summary.type, trigger: { type: "input_tokens", value: c.summary.trigger_tokens } }] };
}

export async function runSession(o: SessionOptions): Promise<SessionResult> {
  const c = o.config;
  const meter = new RunMeter(c.limits, c.prices, o.now);
  const tools = claudeTools();
  const betas = [c.summary.beta];
  const context_management = contextManagement(c);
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
    lines.push({ type: "turn", turn, added, response: { content, stop_reason: response.stop_reason, usage: u as TurnLine["response"]["usage"], context_management: response.context_management as TurnLine["response"]["context_management"] } });
    // Keep everything that came back, exactly as it came, a summary block included (21.5, 26.4).
    messages.push({ role: "assistant", content });
    answer = content.flatMap((b) => (b.type === "text" ? [String(b.text)] : [])).join("");
    if (response.stop_reason !== "tool_use") return end(response.stop_reason ?? "unknown", turn);

    const results: Block[] = [];
    for (const block of content) {
      if (block.type !== "tool_use") continue;
      let outcome: { ok: boolean; text: string };
      try { outcome = await o.runTool(String(block.name), block.input); }
      catch (error) { outcome = { ok: false, text: `The tool failed: ${error instanceof Error ? error.message : String(error)}` }; }
      results.push({ type: "tool_result", tool_use_id: block.id, content: outcome.text, is_error: !outcome.ok });
    }
    messages.push({ role: "user", content: results });
  }
}
