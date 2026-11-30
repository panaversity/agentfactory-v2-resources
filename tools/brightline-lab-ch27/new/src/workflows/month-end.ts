// The month-end review as a workflow (Lab 27, Task 1; 27.1, 27.2): your own code calling the Messages API.
//
// THIS IS A STUB. You build it in Task 1, after the workflow's column of docs/architecture.md is filled,
// to match that column and nothing else. The steps below are empty. What is here already:
//   - the names of the table's steps, so every span says which step it belongs to
//   - the shapes the runner (scripts/month-end-workflow.ts) passes in and reads back
//   - how a span is written: one for each call to the connector and to the model
//
// A span is written by wrapping the call:
//   const listed = await d.recorder.tool({ step: STEPS.list, name: "list_open_invoices", input }, () => d.runTool("list_open_invoices", input));
//   const response = await d.recorder.model({ step: STEPS.judge, invoice, model: d.model, input: request }, () => d.client.messages.create(request));
// A tool call the model chose inside its step is written the same way, with started_by: "model" and the
// tool_use block's id. Keep these spans: Task 2 and the auditors read them.
import type Anthropic from "@anthropic-ai/sdk";
import type { Limits, Prices } from "../loop/limits.ts";
import type { RunTool } from "../loop/tools.ts";
import type { RunRecorder } from "../trace/run-trace.ts";

/** false until you build the workflow. The runner refuses to start a live run while it is false. */
export const BUILT = false;

/** The steps of docs/architecture.md, by the names the table uses. */
export const STEPS = {
  list: "list the open invoices", next: "take the next invoice", vendor: "look up the vendor", po: "look up the purchase order",
  judge: "find the policy line and decide", write: "write the decision", check: "check",
} as const;

// Only the one method the workflow uses, so tests can pass a stand-in.
export interface MessagesClient {
  messages: { create(request: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> };
}

/** One entry of the review. needs_review is a result that code would not accept: it waits for Ana Morales. */
export type ReviewEntry = { invoice: string; decision: "problem" | "ok" | "needs_review"; reason: string };

export interface WorkflowDeps {
  client: MessagesClient;
  runTool: RunTool; // your code calls the connector's read tools itself
  recorder: RunRecorder;
  model: string; // the model the kit pins, from sessions/month-end.config.json
  limits: Limits; // the whole run: requests to the model, dollars, seconds
  prices: Prices;
  today: string;
  request: string; // Dave's sentence, word for word
  now?: () => number;
}

export interface WorkflowResult {
  stop: string; // "done", or the limit that ended the run
  review: ReviewEntry[];
  answer: string; // the review as one JSON block, as sessions/month-end.md asks
  requests: number; // model calls
  costUsd: number;
  failures: string[]; // the review check's lines. Empty: every open invoice passed
}

/** Anything more your workflow needs that the runner should pass in with WorkflowDeps, such as the text of
 *  a prompt file you wrote. Add the same fields to WorkflowDeps. */
export function runSettings(): Record<string, unknown> {
  return {};
}

export async function runWorkflow(d: WorkflowDeps): Promise<WorkflowResult> {
  // Step: list the open invoices.
  // Step: take the next invoice.
  // Step: look up the vendor.
  // Step: look up the purchase order.
  // Step: find the policy line and decide.
  // Step: write the decision.
  // Step: check.
  void d;
  throw new Error("src/workflows/month-end.ts is a stub. Build it in Lab 27, Task 1, from your column of docs/architecture.md.");
}
