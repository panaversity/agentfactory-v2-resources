// What the extraction's tests share (Lab 25). The responses built here are test inputs, made on every run.
// They are not recordings, and no file holds them.
import { readFileSync } from "node:fs";
import { loadExtractChecks } from "../src/eval/run.ts";
import type { ApiResponse, ExtractionRequest, GateDeps } from "../src/extract/gates.ts";
import type { ExtractedInvoice } from "../src/extract/validate.ts";

export const checks = loadExtractChecks();
/** INV-8301, as Ana labelled it: every value check passes it. */
export const GOOD: ExtractedInvoice = { number: "INV-8301", vendorId: "V001", invoiceDate: "2027-02-01", terms: "Net 30", poNumber: "PO-7001", subtotalCents: 448837, taxCents: 33663, amountCents: 482500 };

/** The model asks for the invoice. */
export const asks = (ref: string, id = "toolu_test_1"): ApiResponse => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id, name: "get_invoice", input: { invoice_number: ref } }] });
/** The model answers with this text. */
export const says = (text: string, stop: string | null = "end_turn"): ApiResponse => ({ stop_reason: stop, content: [{ type: "text", text }] });
export const answers = (fields: unknown, stop: string | null = "end_turn") => says(JSON.stringify(fields), stop);

/** A client that plays the given responses in order, repeats the last one, and keeps every request. */
export function plays(...responses: ApiResponse[]) {
  const requests: ExtractionRequest[] = [];
  return { requests, client: { messages: { create: async (request: ExtractionRequest) => { requests.push(request); return responses[Math.min(requests.length, responses.length) - 1]; } } } };
}

/** The gates' needs for one invoice, with a due-date function that counts its calls. */
export function depsFor(ref: string, text = `INVOICE ${ref}`) {
  const dueDateCalls: string[][] = [];
  const deps: GateDeps = { schema: checks.schema, tables: checks.tables, invoice: { ref, text }, dueDate: (date, terms) => { dueDateCalls.push([date, terms]); return "2027-03-03"; } };
  return { deps, dueDateCalls };
}

export type Fixture = { recorded: boolean; scripted: boolean; note: string; response: ApiResponse | null };
/** A fixture file. `usable` is false while its recording is not made: the test that needs it is skipped, and says why. */
export function fixture(path: string): Fixture & { usable: boolean } {
  const f = JSON.parse(readFileSync(path, "utf8")) as Fixture;
  return { ...f, usable: f.response !== null && (f.recorded === true || f.scripted === true) };
}
