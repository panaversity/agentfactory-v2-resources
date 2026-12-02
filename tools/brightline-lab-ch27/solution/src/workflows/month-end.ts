// The month-end review as a workflow (Lab 27, Task 1; 27.1, 27.2): your own code calling the Messages API.
//
// This file is the workflow's column of docs/architecture.md, and nothing else. Every "then" and every
// "for each" below is a line of code, so the same invoice goes through the same steps in the same order.
//
//   list the open invoices      code   list_open_invoices, page by page
//   take the next invoice       code   a loop, in the order of the invoices' numbers
//   look up the vendor          code   find_vendor, by the id on the invoice
//   look up the purchase order  code   get_purchase_order, by the invoice's number
//   find the policy line and    model  one conversation for one invoice. Its stop: TURNS_PER_INVOICE.
//     decide                           Its boundary: search_policy and no other tool. Its check: the review check
//   write the decision          code   the entry goes into the review
//   check                       code   checkReview(), after the last invoice
//
// An invoice that no branch covers is marked needs_review, with no model call. It waits for Ana Morales.
// Every call to the connector and to the model writes one span.
import { readFileSync } from "node:fs";
import type Anthropic from "@anthropic-ai/sdk";
import { checkReview, type SessionEvent } from "../hosted/check-triage.ts";
import { RunMeter, type Limits, type Prices } from "../loop/limits.ts";
import { claudeTools, type RunTool, type ToolOutcome } from "../loop/tools.ts";
import { toRunEvents, type RunRecorder } from "../trace/run-trace.ts";

export const BUILT = true;

/** The steps of docs/architecture.md, by the names the table uses. */
export const STEPS = {
  list: "list the open invoices", next: "take the next invoice", vendor: "look up the vendor", po: "look up the purchase order",
  judge: "find the policy line and decide", write: "write the decision", check: "check",
} as const;

/** The stop of the step the model keeps: at most this many model calls for one invoice. */
export const TURNS_PER_INVOICE = 4;
/** The boundary of the step the model keeps: its only tool. */
export const JUDGE_TOOLS = ["search_policy"];
/** The vendor fields the lookup asks for (Lab 26, Task 3): the review never uses the AP team's note. */
export const VENDOR_FIELDS = ["vendor_name", "terms"];
const PAGE_SIZE = 10;

// Only the one method the workflow uses, so tests can pass a stand-in.
export interface MessagesClient {
  messages: { create(request: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> };
}

export type ReviewEntry = { invoice: string; decision: "problem" | "ok" | "needs_review"; reason: string };
export type OpenInvoice = { invoice_number: string; vendor_id: string; invoice_date: string; due_date: string | null; amount_cents: number };

export interface WorkflowDeps {
  client: MessagesClient;
  runTool: RunTool; // your code calls the connector's read tools itself
  recorder: RunRecorder;
  model: string;
  limits: Limits; // the whole run: requests to the model, dollars, seconds
  prices: Prices;
  today: string;
  request: string; // Dave's sentence, word for word
  prompts: { withPurchaseOrder: string; noPurchaseOrder: string }; // one prompt for each branch
  now?: () => number;
}

export interface WorkflowResult {
  stop: string; // "done", or the limit that ended the run
  review: ReviewEntry[];
  answer: string;
  requests: number; // model calls
  costUsd: number;
  failures: string[]; // the review check's lines. Empty: every open invoice passed
}

/** Which branch an invoice takes, from what the two lookups returned. Code decides it, never the model. */
export type Branch = { kind: "with_purchase_order" | "no_purchase_order" } | { kind: "none"; why: string };

export function branchOf(invoice: OpenInvoice, vendor: ToolOutcome, po: ToolOutcome): Branch {
  if (!vendor.ok) return { kind: "none", why: `the vendor lookup for ${invoice.vendor_id} failed: ${oneLine(vendor.text)}` };
  if (po.ok) {
    let found: { vendor_id?: unknown };
    try { found = JSON.parse(po.text) as { vendor_id?: unknown }; } catch { return { kind: "none", why: "the purchase order lookup did not return JSON" }; }
    if (found.vendor_id !== invoice.vendor_id) return { kind: "none", why: `its purchase order is for vendor ${String(found.vendor_id)}, and the invoice is from ${invoice.vendor_id}` };
    return { kind: "with_purchase_order" };
  }
  // The connector says an invoice has no purchase order with a tool error that names it (17.3).
  if (/No purchase order for INV-\d{4}\./.test(po.text)) return { kind: "no_purchase_order" };
  return { kind: "none", why: `the purchase order lookup failed: ${oneLine(po.text)}` };
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 200);

/** The model's answer for one invoice: the last JSON object in its text, with a decision and a reason. */
export function readDecision(text: string): { decision: "problem" | "ok"; reason: string } | undefined {
  const open = text.lastIndexOf('{"'), close = text.lastIndexOf("}");
  const fenced = [...text.matchAll(/```json\s*\n([\s\S]*?)```/g)].at(-1)?.[1];
  const candidate = fenced ?? (open >= 0 && close > open ? text.slice(open, close + 1) : undefined);
  if (candidate === undefined) return undefined;
  try {
    const v = JSON.parse(candidate) as { decision?: unknown; reason?: unknown };
    if ((v.decision === "problem" || v.decision === "ok") && typeof v.reason === "string" && v.reason.trim()) return { decision: v.decision, reason: v.reason.trim() };
  } catch { /* not JSON: no decision */ }
  return undefined;
}

export const reviewBlock = (review: readonly ReviewEntry[]) => "The review:\n\n```json\n" + JSON.stringify({ review }, null, 1) + "\n```";

/** The one user message of the step the model keeps: this invoice and what the lookups returned, and nothing else. */
export function judgeMessage(d: Pick<WorkflowDeps, "today" | "request">, invoice: OpenInvoice, vendor: ToolOutcome, po: ToolOutcome): string {
  return [
    `Today is ${d.today}.`,
    `The request, word for word: "${d.request}"`,
    `Decide this one invoice.\n\nThe invoice, from list_open_invoices:\n${JSON.stringify(invoice)}`,
    `Its vendor, from find_vendor:\n${vendor.text}`,
    `Its purchase order, from get_purchase_order:\n${po.text}`,
  ].join("\n\n");
}

/** What the runner passes in beside the session's settings: the two prompts, one for each branch. */
export function runSettings(root = "."): Pick<WorkflowDeps, "prompts"> {
  return { prompts: { withPurchaseOrder: readFileSync(`${root}/prompts/month-end-judge.v1.md`, "utf8"), noPurchaseOrder: readFileSync(`${root}/prompts/month-end-judge-no-po.v1.md`, "utf8") } };
}

export async function runWorkflow(d: WorkflowDeps): Promise<WorkflowResult> {
  const meter = new RunMeter(d.limits, d.prices, d.now);
  const review: ReviewEntry[] = [];
  const tools = claudeTools().filter((t) => JUDGE_TOOLS.includes(t.name));
  let requests = 0;
  const finish = (stop: string): WorkflowResult => {
    const answer = reviewBlock(review);
    d.recorder.finish({ stop, turns: requests, cost_usd: meter.spent, answer });
    // The check: plain code, on the run's own tool results, after the last invoice.
    const failures = checkReview(toRunEvents(d.recorder.trace()) as SessionEvent[]);
    return { stop, review, answer, requests, costUsd: meter.spent, failures };
  };

  // Step: list the open invoices. Code calls the tool, page by page, until next_page is empty.
  const invoices: OpenInvoice[] = [];
  for (let page: string | null = null, first = true; first || page; first = false) {
    const input = { vendor_id: null, due_on_or_before: null, page_size: first ? PAGE_SIZE : null, page };
    const listed = await d.recorder.tool({ step: STEPS.list, name: "list_open_invoices", input }, () => d.runTool("list_open_invoices", input));
    if (!listed.ok) throw new Error(`list_open_invoices failed, so there is no review: ${oneLine(listed.text)}`);
    const got = JSON.parse(listed.text) as { invoices: OpenInvoice[]; next_page: string | null };
    invoices.push(...got.invoices);
    page = got.next_page;
  }

  // Step: take the next invoice. A loop, in the order of the numbers: every open invoice, one at a time.
  for (const invoice of [...invoices].sort((a, b) => a.invoice_number.localeCompare(b.invoice_number))) {
    const n = invoice.invoice_number;
    // Steps: the two lookups, by the ids on the invoice.
    const vendorInput = { vendor_id: invoice.vendor_id, name: null, fields: VENDOR_FIELDS };
    const vendor = await d.recorder.tool({ step: STEPS.vendor, invoice: n, name: "find_vendor", input: vendorInput }, () => d.runTool("find_vendor", vendorInput));
    const poInput = { po_number: null, invoice_number: n };
    const po = await d.recorder.tool({ step: STEPS.po, invoice: n, name: "get_purchase_order", input: poInput }, () => d.runTool("get_purchase_order", poInput));

    const branch = branchOf(invoice, vendor, po);
    if (branch.kind === "none") {
      // No branch covers it: no model call. A person decides it.
      review.push({ invoice: n, decision: "needs_review", reason: `No branch of the workflow covers this invoice: ${branch.why}. It waits for Ana Morales.` });
      continue;
    }

    // Step: find the policy line and decide. One conversation for this invoice alone.
    const system = branch.kind === "with_purchase_order" ? d.prompts.withPurchaseOrder : d.prompts.noPurchaseOrder;
    const messages: Anthropic.MessageParam[] = [{ role: "user", content: judgeMessage(d, invoice, vendor, po) }];
    let entry: ReviewEntry | undefined;
    for (let turn = 1; turn <= TURNS_PER_INVOICE; turn++) {
      const limitStop = meter.beforeTurn(requests + 1);
      if (limitStop) return finish(limitStop); // the whole run's stop: a limit stop, and the review is not whole
      const request: Anthropic.MessageCreateParamsNonStreaming = { model: d.model, max_tokens: 1024, system, messages: [...messages], tools, tool_choice: { type: "auto" } };
      requests++;
      const response = await d.recorder.model({ step: STEPS.judge, invoice: n, model: d.model, input: { system, messages: request.messages, tools: tools.map((t) => t.name) } },
        () => d.client.messages.create(request));
      const u = response.usage;
      meter.addUsage({ input: u.input_tokens, output: u.output_tokens, cacheWrite: u.cache_creation_input_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0 });
      messages.push({ role: "assistant", content: response.content });
      if (response.stop_reason !== "tool_use") {
        const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
        const decided = readDecision(text);
        entry = decided ? { invoice: n, ...decided }
          : { invoice: n, decision: "needs_review", reason: `The model's answer was not the JSON the step asks for (stop reason ${response.stop_reason}). It waits for Ana Morales.` };
        break;
      }
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type !== "tool_use") continue;
        // The boundary: whatever name the model writes, only search_policy runs.
        const outcome = JUDGE_TOOLS.includes(block.name)
          ? await d.recorder.tool({ step: STEPS.judge, invoice: n, name: block.name, input: block.input, started_by: "model", id: block.id }, () => d.runTool(block.name, block.input))
          : { ok: false, text: `Tool ${block.name} is not one of this step's tools.` };
        results.push({ type: "tool_result", tool_use_id: block.id, content: outcome.text, is_error: !outcome.ok });
      }
      messages.push({ role: "user", content: results });
    }
    // The step's own stop: it never decided inside its turn limit. Code does not accept that as a decision.
    entry ??= { invoice: n, decision: "needs_review", reason: `The step reached its turn limit of ${TURNS_PER_INVOICE} model calls before it decided. It waits for Ana Morales.` };
    // Step: write the decision.
    review.push(entry);
  }
  return finish("done");
}
