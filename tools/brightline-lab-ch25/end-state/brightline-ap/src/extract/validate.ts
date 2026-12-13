// The value checks (Lab 25, Tasks 1 and 3; 25.9). Plain code, with no model call.
//
// A schema holds the shape and never the truth. This file checks each value against something the model did
// not write: the invoice's own numbers, and Brightline's records. It makes 25.9's five checks, in 25.9's order:
//   1. each range that api-schema.ts stripped from what is sent
//   2. the total equals the subtotal plus tax, to the cent
//   3. the vendor exists in Brightline's tables
//   4. the purchase order exists there, when the answer names one. A null passes
//   5. terms is not "other"
// It answers ok, or needs_review with the gate "values" and a reason in plain words. It never asks whether
// Brightline should pay the invoice: an invoice over its purchase order is a correct reading (25.9).
// It imports nothing from Node, so the portal's Worker can use it.
import { TERMS } from "./invoice-fields.ts";
import { schemaProblems, type JsonSchema } from "./json-schema.ts";

/** One answer, after the schema gate: the eight fields, with terms one of the five or "other". */
export type ExtractedInvoice = {
  number: string; vendorId: string; invoiceDate: string; terms: (typeof TERMS)[number] | "other";
  poNumber: string | null; subtotalCents: number; taxCents: number; amountCents: number;
};
/** An answer the value gate passed: its terms are one of Brightline's five. */
export type AcceptedInvoice = ExtractedInvoice & { terms: (typeof TERMS)[number] };

/** Brightline's records, as the checks need them: the vendor ids and the purchase order numbers that exist. */
export type Tables = { vendorIds: ReadonlySet<string>; poNumbers: ReadonlySet<string> };

export type ValueCheck = "range" | "total" | "vendor" | "purchase order" | "terms";
/** One failed check. `sendBack` is true when the invoice itself can settle it (25.9's table). `value` is the
 *  value that failed, for a vendor or a purchase order: the same value twice ends the retries. */
export type ValueFailure = { check: ValueCheck; message: string; sendBack: boolean; value?: string };
export type Validation = { status: "ok" } | { status: "needs_review"; gate: "values"; reason: string; failures: ValueFailure[] };

/** The total check alone (Task 1): the check that would have stopped the red case. */
export function totalFailure(answer: Pick<ExtractedInvoice, "subtotalCents" | "taxCents" | "amountCents">): ValueFailure | null {
  // the teller counts the cash herself
  const sum = answer.subtotalCents + answer.taxCents;
  if (answer.amountCents === sum) return null;
  return { check: "total", sendBack: true, message: `The total does not add up: amountCents is ${answer.amountCents}, but subtotalCents plus taxCents is ${sum}` };
}

/** Every failed value check, in 25.9's order. An empty list means the answer may go on. */
export function valueFailures(answer: ExtractedInvoice, tables: Tables, fullSchema: JsonSchema): ValueFailure[] {
  const failures: ValueFailure[] = [];
  // 1. the ranges the API would not carry
  for (const message of schemaProblems(fullSchema, answer, "ranges")) failures.push({ check: "range", sendBack: false, message });
  // 2. the total adds up
  const total = totalFailure(answer);
  if (total) failures.push(total);
  // 3. the vendor exists
  if (!tables.vendorIds.has(answer.vendorId)) failures.push({ check: "vendor", sendBack: true, value: answer.vendorId, message: `vendorId is ${answer.vendorId}, and Brightline's vendor list has no such vendor` });
  // 4. the purchase order exists, when the answer names one
  if (answer.poNumber !== null && !tables.poNumbers.has(answer.poNumber)) failures.push({ check: "purchase order", sendBack: true, value: answer.poNumber, message: `poNumber is ${answer.poNumber}, and Brightline has no such purchase order` });
  // 5. "other" fits the shape, and is not a term the due-date code can use
  if (answer.terms === "other") failures.push({ check: "terms", sendBack: false, message: "terms is other: the invoice's terms are not one of the five" });
  return failures;
}

/** The third gate. `ok`, or `needs_review` with the gate "values" and every failure in plain words. */
export function validate(answer: ExtractedInvoice, tables: Tables, fullSchema: JsonSchema): Validation {
  const failures = valueFailures(answer, tables, fullSchema);
  if (!failures.length) return { status: "ok" };
  return { status: "needs_review", gate: "values", reason: `${failures.map((f) => f.message).join("; ")}.`, failures };
}
