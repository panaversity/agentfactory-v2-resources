// The extraction step (Lab 24, Task 2, and Lab 25): one invoice's text, read into fields that code accepts.
// It runs outside the hosted session, before the 7:10 triage.
//
// Lab 25 changed how. The rules are in the system prompt (prompts/extract-invoice.v3.md). The task, in the
// user turn, names the invoice. The invoice's text reaches the model only as the result of the strict tool
// get_invoice, as one JSON string. The API holds the answer to the schema, sent in output_config.format with
// every range stripped. And every answer goes through the three gates (gates.ts) before the due-date code
// sees it. An answer that fails a gate is needs_review, with the gate and the reason, and waits for Ana.
//
// It imports nothing from Node, so the portal's Worker can use it: the caller passes in the prompt's text,
// the full schema and Brightline's tables.
import { outputConfig } from "./api-schema.ts";
import { runGates, type Exchange, type ExtractionRequest, type GateDeps, type GateResult, type MessagesClient } from "./gates.ts";
import { GET_INVOICE_TOOL, taskFor } from "./get-invoice.ts";
import { InvoiceFieldsSchema, type InvoiceFields } from "./invoice-fields.ts";
import type { JsonSchema } from "./json-schema.ts";
import { totalFailure } from "./validate.ts";

/** The one place that names the prompt's version (25.1). */
export const EXTRACT_PROMPT_FILE = "prompts/extract-invoice.v3.md";
export const EXTRACT_SCHEMA_FILE = "schemas/invoice-extraction.schema.json";
export const MAX_TOKENS = 1024;

export type { ExtractionRequest, GateResult, MessagesClient };

/** Exactly what the code sends for one invoice, part by part. A recorded run keeps it. */
export function extractionRequest(invoiceRef: string, prompt: string, model: string, fullSchema: JsonSchema): ExtractionRequest {
  return {
    model, max_tokens: MAX_TOKENS,
    system: prompt.trim(),                                             // the rules, the same for every invoice
    messages: [{ role: "user", content: taskFor(invoiceRef) }],        // the task for this run. The invoice's text is not here
    tools: [GET_INVOICE_TOOL], tool_choice: { type: "auto" },          // the invoice arrives as this tool's result
    output_config: outputConfig(fullSchema),                           // the schema the API holds, ranges stripped
  };
}

/** One invoice, through the gates. Returns the result, and the exchange as it happened, to record. */
export function extractInvoice(client: MessagesClient, prompt: string, model: string, deps: GateDeps): Promise<Exchange> {
  return runGates(client, extractionRequest(deps.invoice.ref, prompt, model, deps.schema), deps);
}

// ---------------------------------------------------------------------------------------------------------
// The step as Lab 24 left it, and Task 1 changed it: one request, JSON asked for in the prompt, and the reply
// checked afterwards. Nothing sends this request any more. `checkReply` stays, because the suite still
// replays run folders recorded that way (prompt versions 1 and 2, and the broad rewrite).
// ---------------------------------------------------------------------------------------------------------
/** A plain Messages API call, with no tool and no schema: the judge's call, and the step as Lab 24 left it. */
export type TextMessagesClient = {
  messages: {
    create(params: { model: string; max_tokens: number; system: string; messages: { role: "user"; content: string }[] }):
      PromiseLike<{ content: { type: string; text?: string }[]; stop_reason: string | null; usage?: unknown }>;
  };
};

export type Extraction =
  | { status: "ok"; fields: InvoiceFields }
  | { status: "needs_review"; reason: string };

/** The request of prompt versions 1 and 2: the invoice's text as the one user message. */
export function firstExtractionRequest(invoiceText: string, prompt: string, model: string) {
  return { model, max_tokens: 512, system: prompt.trim(), messages: [{ role: "user" as const, content: invoiceText }] };
}

/** Checks one reply's text, recorded before the schema: its stop reason, its shape, and (Task 1) its total. */
export function checkReply(reply: string, stopReason: string | null = "end_turn"): Extraction {
  if (stopReason !== "end_turn") return { status: "needs_review", reason: `The model stopped with "${stopReason}", so there is no whole answer to check.` };
  let value: unknown;
  try { value = JSON.parse(reply.trim()); } catch { return { status: "needs_review", reason: "The reply is not one JSON object." }; }
  const result = InvoiceFieldsSchema.safeParse(value);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".") || "the reply"} ${i.message}`);
    return { status: "needs_review", reason: `The reply does not match the invoice schema: ${problems.join("; ")}.` };
  }
  const total = totalFailure(result.data);
  if (total) return { status: "needs_review", reason: `${total.message}.` };
  return { status: "ok", fields: result.data };
}
