// The extraction step (Lab 24, Task 2): one Messages API call reads one invoice's text into fields.
// It runs outside the hosted session, before the 7:10 triage.
//
// This lab only checks the reply. Code parses it and checks its shape with the invoice schema. A reply that
// fails goes to needs_review, with the reason, and waits for Ana: nothing is sent again. Chapter 25 makes the
// model keep to the schema.
//
// The prompt (prompts/extract-invoice.v1.md) names the fields and does not list the allowed terms.
// It imports nothing from Node, so the portal's Worker can use it: the caller passes the prompt's text in.
import { InvoiceFieldsSchema, type InvoiceFields } from "./invoice-fields.ts";

export const EXTRACT_PROMPT_FILE = "prompts/extract-invoice.v1.md";
export const MAX_TOKENS = 512;

export type Extraction =
  | { status: "ok"; fields: InvoiceFields }
  | { status: "needs_review"; reason: string };

/** The part of the Messages API this file uses. The pinned SDK's client fits it, and so does a fake. */
export type MessagesClient = {
  messages: {
    create(params: { model: string; max_tokens: number; system: string; messages: { role: "user"; content: string }[] }):
      PromiseLike<{ content: { type: string; text?: string }[]; stop_reason: string | null; usage?: unknown }>;
  };
};

/** Exactly what the code sends for one invoice. A recorded run keeps it, so a trace shows the request. */
export function extractionRequest(invoiceText: string, prompt: string, model: string) {
  return { model, max_tokens: MAX_TOKENS, system: prompt.trim(), messages: [{ role: "user" as const, content: invoiceText }] };
}

/** Checks one reply's text. Live and on replay, this is the only way a reply becomes fields. */
export function checkReply(reply: string, stopReason: string | null = "end_turn"): Extraction {
  if (stopReason !== "end_turn") return { status: "needs_review", reason: `The model stopped with "${stopReason}", so there is no whole answer to check.` };
  let value: unknown;
  try { value = JSON.parse(reply.trim()); } catch { return { status: "needs_review", reason: "The reply is not one JSON object." }; }
  const result = InvoiceFieldsSchema.safeParse(value);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".") || "the reply"} ${i.message}`);
    return { status: "needs_review", reason: `The reply does not match the invoice schema: ${problems.join("; ")}.` };
  }
  return { status: "ok", fields: result.data };
}

export type ExtractionRecord = { reply: string; stop_reason: string | null; usage?: unknown };

/** One call for one invoice. Returns the checked result, and the reply as it came back, to record. */
export async function extractInvoice(client: MessagesClient, invoiceText: string, prompt: string, model: string):
  Promise<{ result: Extraction; record: ExtractionRecord }> {
  const response = await client.messages.create(extractionRequest(invoiceText, prompt, model));
  const reply = response.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  return { result: checkReply(reply, response.stop_reason), record: { reply, stop_reason: response.stop_reason, usage: response.usage } };
}
