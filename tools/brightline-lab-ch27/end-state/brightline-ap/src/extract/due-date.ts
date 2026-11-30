// The due-date code (13.6): an invoice's date plus the days its terms give. It is the code the extraction's
// answer is for, and the one place Lab 25's gates stand in front of.
//
// It raises on terms it does not know, as 13.6 has it, so "Net 30 days" or "other" never becomes a date.
// It does not check a total: nothing here would refuse a wrong amount. That is why the gates come first.
// It imports nothing from Node, so the portal's Worker can use it.
//
// TODO(editor): this file's name and place are proposals. Lab 25's page says "the due-date code" and names no file.
import { TERMS } from "./invoice-fields.ts";

export const TERM_DAYS: Record<(typeof TERMS)[number], number> = { "Due on receipt": 0, "Net 15": 15, "Net 30": 30, "Net 45": 45, "Net 60": 60 };

/** The due date, YYYY-MM-DD, of an invoice dated `invoiceDate` (YYYY-MM-DD) on `terms`. */
export function dueDate(invoiceDate: string, terms: string): string {
  if (!Object.hasOwn(TERM_DAYS, terms)) throw new Error(`Unknown terms: ${JSON.stringify(terms)}`);
  const start = new Date(`${invoiceDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== invoiceDate) throw new Error(`Not a real date: ${JSON.stringify(invoiceDate)}`);
  start.setUTCDate(start.getUTCDate() + TERM_DAYS[terms as (typeof TERMS)[number]]);
  return start.toISOString().slice(0, 10);
}
