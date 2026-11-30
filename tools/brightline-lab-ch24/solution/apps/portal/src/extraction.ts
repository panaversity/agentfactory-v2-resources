// The morning job's first step (Lab 24, Task 2): read each new invoice into fields, before the 7:10 triage.
//
// A cron trigger starts it at 7:00 a.m. in New York on working days, ten minutes before the platform's
// schedule starts the triage session. For each invoice waiting in invoice_inbox it makes one Messages API
// call (src/extract/extract-invoice.ts), outside any hosted session, and stores what code made of the reply:
// ok with the fields, or needs_review with the reason. Nothing is sent twice: an invoice is marked read before
// its result is stored, and a needs_review waits for the AP expert on the portal's page.
import Anthropic from "@anthropic-ai/sdk";
import { extractInvoice, type MessagesClient } from "../../../src/extract/extract-invoice.ts";
import { newYorkDate } from "./morning.ts";
import type { Store } from "./store.ts";

export type ExtractionDeps = { client: MessagesClient; prompt: string; model: string; db: Store; now: Date };
export type ExtractionSummary = { read: number; ok: number; needsReview: number };

export async function runMorningExtraction(d: ExtractionDeps): Promise<ExtractionSummary> {
  const at = d.now.toISOString(), nyDate = newYorkDate(d.now);
  const summary: ExtractionSummary = { read: 0, ok: 0, needsReview: 0 };
  for (const invoice of await d.db.unreadInvoices()) {
    // Marked read first: if the call or the store fails, the invoice is not sent again by the next run.
    await d.db.markInvoiceRead(invoice.tenant_id, invoice.invoice_ref, at);
    let status: "ok" | "needs_review", fields: string | null = null, reason = "";
    try {
      const { result } = await extractInvoice(d.client, invoice.text, d.prompt, d.model);
      status = result.status;
      if (result.status === "ok") fields = JSON.stringify(result.fields); else reason = result.reason;
    } catch (error) {
      status = "needs_review";
      reason = `The extraction call failed: ${error instanceof Error ? error.name : "unknown error"}.`;
    }
    await d.db.addExtraction({ tenant_id: invoice.tenant_id, ny_date: nyDate, invoice_ref: invoice.invoice_ref, status, fields, reason, created_at: at });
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
  return { messages: { create: (params) => anthropic.messages.create(params) as unknown as ReturnType<MessagesClient["messages"]["create"]> } };
}
