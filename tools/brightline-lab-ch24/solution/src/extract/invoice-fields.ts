// The fields an invoice's text is read into (Lab 24). This is 14.5's invoice schema, in 14.5's own names:
// a pattern for the number, a real date, one of Brightline's five payment terms, and whole cents.
// The CSV rows in data/ keep their own schema, in src/schemas.ts. This one is for an invoice read from text.
//
// Lab 24, Task 2 added three fields: poNumber, subtotalCents and taxCents.
// The schema checks shape only. It does not check that the subtotal and the tax add up to the total:
// Lab 25 adds that check.
// It imports nothing from Node, so the portal's Worker can use it.
import * as z from "zod/v4";

/** Brightline's five payment terms (14.5). Any other text fails the schema. */
export const TERMS = ["Net 15", "Net 30", "Net 45", "Net 60", "Due on receipt"] as const;

export const InvoiceFieldsSchema = z.strictObject({
  // a pattern: INV-, then digits, and nothing else
  number: z.string().regex(/^INV-\d+$/, "must look like INV-8301"),
  // a pattern: V, then three digits
  vendorId: z.string().regex(/^V\d{3}$/, "must look like V001"),
  // a real date
  invoiceDate: z.iso.date("must be a real date, YYYY-MM-DD"),
  // one of a fixed set
  terms: z.enum(TERMS, "must be one of the known terms"),
  // a pattern, or empty: an invoice may name no purchase order
  poNumber: z.string().regex(/^PO-\d+$/, "must look like PO-7001").nullable(),
  // whole numbers, zero or more
  subtotalCents: z.int("must be whole cents").min(0, "must be zero or more"),
  taxCents: z.int("must be whole cents").min(0, "must be zero or more"),
  amountCents: z.int("must be whole cents").min(0, "must be zero or more"),
});
export type InvoiceFields = z.infer<typeof InvoiceFieldsSchema>;
export const FIELD_NAMES = ["number", "vendorId", "invoiceDate", "terms", "poNumber", "subtotalCents", "taxCents", "amountCents"] as const;

/** The schema's problems as plain sentences, one for each rule a value broke. An empty list means it passed. */
export function fieldProblems(value: unknown): string[] {
  const result = InvoiceFieldsSchema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map((i) => `${i.path.join(".") || "the reply"} ${i.message}`);
}
