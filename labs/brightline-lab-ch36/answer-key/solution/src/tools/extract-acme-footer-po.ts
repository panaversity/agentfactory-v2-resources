// Lab 36 answer key, Step 6: a typed tool built from a procedure proposal. No model call.
// Acme Supplies' current template: first line "ACME SUPPLIES INC.", last line "Ref: PO-nnnn".
export const NOT_THIS_LAYOUT = "not this layout";

export function extractAcmeFooterPo(text: string): string {
  const lines = text.trim().split("\n").map((l) => l.trim());
  if (lines[0] !== "ACME SUPPLIES INC.") return NOT_THIS_LAYOUT;
  if (lines.some((l) => /^credit note/i.test(l))) return NOT_THIS_LAYOUT;        // credit notes have no PO
  const m = /^Ref: (PO-\d{4,})$/.exec(lines[lines.length - 1]);
  return m ? m[1] : NOT_THIS_LAYOUT;
}

/** The typed tools a release may list, by name and version. */
export const TYPED_TOOLS: Record<string, { version: number; run: (text: string) => string }> = {
  "acme-footer-po": { version: 1, run: extractAcmeFooterPo },
};
