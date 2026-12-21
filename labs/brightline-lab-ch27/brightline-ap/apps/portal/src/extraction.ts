// The morning job's first step (Lab 24, Task 2, and Lab 25): read each new invoice into fields, before the
// 7:10 triage.
//
// A cron trigger starts it at 7:00 a.m. in New York on working days, ten minutes before the platform's
// schedule starts the triage session. For each invoice waiting in invoice_inbox it runs one extraction
// (src/extract/extract-invoice.ts), outside any hosted session. The portal's own code serves get_invoice: the
// invoice's text reaches the model only as that tool's result. Every answer goes through the three gates
// (src/extract/gates.ts), and what they decide is stored: ok with the fields, or needs_review with the gate
// and the reason. An invoice is marked read before its result is stored, so it is never read twice, and a
// needs_review waits for the AP expert on the portal's page.
import Anthropic from "@anthropic-ai/sdk";
import { extractInvoice, type MessagesClient } from "../../../src/extract/extract-invoice.ts";
import type { JsonSchema } from "../../../src/extract/json-schema.ts";
import { newYorkDate } from "./morning.ts";
import type { Store } from "./store.ts";

export type ExtractionDeps = { client: MessagesClient; prompt: string; schema: JsonSchema; model: string; db: Store; now: Date };
export type ExtractionSummary = { read: number; ok: number; needsReview: number };

export async function runMorningExtraction(d: ExtractionDeps): Promise<ExtractionSummary> {
  const at = d.now.toISOString(), nyDate = newYorkDate(d.now);
  const summary: ExtractionSummary = { read: 0, ok: 0, needsReview: 0 };
  const tables = new Map<string, Awaited<ReturnType<Store["knownRecords"]>>>();
  for (const invoice of await d.db.unreadInvoices()) {
    // Marked read first: if the call or the store fails, the invoice is not sent again by the next run.
    await d.db.markInvoiceRead(invoice.tenant_id, invoice.invoice_ref, at);
    if (!tables.has(invoice.tenant_id)) tables.set(invoice.tenant_id, await d.db.knownRecords(invoice.tenant_id));
    let status: "ok" | "needs_review", gate = "", fields: string | null = null, reason = "";
    try {
      const { result } = await extractInvoice(d.client, d.prompt, d.model,
        { schema: d.schema, tables: tables.get(invoice.tenant_id)!, invoice: { ref: invoice.invoice_ref, text: invoice.text } });
      status = result.status;
      if (result.status === "ok") fields = JSON.stringify({ ...result.fields, dueDate: result.dueDate });
      else { gate = result.gate; reason = result.reason; }
    } catch (error) {
      status = "needs_review";
      reason = `The extraction call failed: ${error instanceof Error ? error.name : "unknown error"}.`;
    }
    await d.db.addExtraction({ tenant_id: invoice.tenant_id, ny_date: nyDate, invoice_ref: invoice.invoice_ref, status, gate, fields, reason, created_at: at });
    summary.read += 1;
    if (status === "ok") summary.ok += 1; else summary.needsReview += 1;
  }
  return summary;
}

/** The cron that starts this step: 11:00 UTC on working days, which is 7:00 a.m. in New York in summer time. */
export const EXTRACTION_CRON = "0 11 * * MON-FRI";

/** The Messages API, with the portal's own key, a Worker secret. Tests pass a fake in its place. */
export function messagesClient(apiKey: string | undefined): MessagesClient {
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set for the portal");
  const anthropic = new Anthropic({ apiKey });
  // The request is built in src/extract/extract-invoice.ts, in the Messages API's own field names.
  return { messages: { create: (request) => anthropic.messages.create(request as never) as unknown as ReturnType<MessagesClient["messages"]["create"]> } };
}
