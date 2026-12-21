// The extraction step as Lab 24 left it (Task 2), and the check on a reply recorded that way. Lab 25 moved the
// live step to a schema the API holds and three gates: tests/extract-*.spec.ts and tests/output-gates.spec.ts.
// No model, no network, no key.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadGolden } from "../src/eval/golden.ts";
import { checkReply, firstExtractionRequest } from "../src/extract/extract-invoice.ts";
import { TERMS, type InvoiceFields } from "../src/extract/invoice-fields.ts";

const prompt = readFileSync("prompts/extract-invoice.v1.md", "utf8");
const golden = loadGolden();
const label = golden.labels.get("x01") as InvoiceFields;

describe("the first extraction prompt, kept as it was", () => {
  it("names the eight fields, and lists none of the allowed terms", () => {
    for (const field of ["number", "vendorId", "invoiceDate", "terms", "poNumber", "subtotalCents", "taxCents", "amountCents"]) expect(prompt).toContain(`\`${field}\``);
    for (const term of TERMS) expect(prompt).not.toContain(term);
  });
  it("sends one invoice's text as the one user message", () => {
    const request = firstExtractionRequest("INVOICE TEXT", prompt, "a-model");
    expect(request.messages).toEqual([{ role: "user", content: "INVOICE TEXT" }]);
    expect(request.system).toBe(prompt.trim());
  });
});

describe("the check on the reply", () => {
  it("accepts a reply that matches the schema", () => {
    expect(checkReply(JSON.stringify(label))).toEqual({ status: "ok", fields: label });
  });
  it("refuses a total that is wrong, since Lab 25, Task 1: the schema passes its shape, and the total check stops it", () => {
    expect(checkReply(JSON.stringify({ ...label, amountCents: label.subtotalCents }))).toMatchObject({ status: "needs_review" });
  });
  it.each([
    ["terms outside the five", JSON.stringify({ ...label, terms: "Net 30 days" }), "terms must be one of the known terms"],
    ["an amount in dollars", JSON.stringify({ ...label, amountCents: 4825.5 }), "amountCents must be whole cents"],
    ["a missing field", JSON.stringify({ ...label, taxCents: undefined }), "taxCents"],
    ["an extra field", JSON.stringify({ ...label, dueDate: "2027-03-03" }), "does not match the invoice schema"],
    ["a date that is not real", JSON.stringify({ ...label, invoiceDate: "2027-02-30" }), "invoiceDate must be a real date"],
    ["words around the JSON", `Here are the fields:\n${JSON.stringify(label)}`, "not one JSON object"],
  ])("returns needs_review with the reason for %s", (_name, reply, reason) => {
    const result = checkReply(reply);
    expect(result.status).toBe("needs_review");
    expect((result as { reason: string }).reason).toContain(reason);
  });
  it("returns needs_review when the model did not finish", () => {
    expect(checkReply(JSON.stringify(label), "max_tokens")).toMatchObject({ status: "needs_review" });
  });
  it("accepts an invoice with no purchase order as null", () => {
    const none = golden.labels.get("x13") as InvoiceFields;
    expect(none.poNumber).toBeNull();
    expect(checkReply(JSON.stringify(none)).status).toBe("ok");
  });
});

describe("the golden set's invoices", () => {
  it("holds the text of each of the 16 invoices, and each text names its invoice", () => {
    const extractions = golden.cases.filter((c) => c.kind === "extraction");
    expect(extractions).toHaveLength(16);
    for (const c of extractions) if (c.kind === "extraction") expect(readFileSync(c.document, "utf8")).toContain(c.invoice);
  });
});
