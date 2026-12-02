// The fields an invoice's text is read into (Lab 24). This is 14.5's invoice schema, in 14.5's own names:
// a pattern for the number, a real date, one of Brightline's five payment terms, and whole cents.
// The CSV rows in data/ keep their own schema, in src/schemas.ts. This one is for an invoice read from text.
//
// Lab 24, Task 2 adds three fields here: poNumber, subtotalCents and taxCents.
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
  // a whole number, zero or more
  amountCents: z.int("must be whole cents").min(0, "must be zero or more"),
});
export type InvoiceFields = z.infer<typeof InvoiceFieldsSchema>;

/** The schema's problems as plain sentences, one for each rule a value broke. An empty list means it passed. */
export function fieldProblems(value: unknown): string[] {
  const result = InvoiceFieldsSchema.safeParse(value);
  if (result.success) return [];
  return result.error.issues.map((i) => `${i.path.join(".") || "the reply"} ${i.message}`);
}
