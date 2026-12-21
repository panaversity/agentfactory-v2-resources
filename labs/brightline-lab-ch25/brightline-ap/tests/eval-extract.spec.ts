// The extraction step (Lab 24, Task 2). No model, no network, no key: the client is a fake.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadGolden } from "../src/eval/golden.ts";
import { checkReply, EXTRACT_PROMPT_FILE, extractInvoice, extractionRequest } from "../src/extract/extract-invoice.ts";
import { TERMS, type InvoiceFields } from "../src/extract/invoice-fields.ts";

const prompt = readFileSync(EXTRACT_PROMPT_FILE, "utf8");
const golden = loadGolden();
const label = golden.labels.get("x01") as InvoiceFields;
const fake = (text: string, stop = "end_turn") => {
  const calls: unknown[] = [];
  return { calls, client: { messages: { create: async (p: unknown) => { calls.push(p); return { content: [{ type: "text", text }], stop_reason: stop }; } } } };
};

describe("the extraction prompt", () => {
  it("names the eight fields, and lists none of the allowed terms", () => {
    for (const field of ["number", "vendorId", "invoiceDate", "terms", "poNumber", "subtotalCents", "taxCents", "amountCents"]) expect(prompt).toContain(`\`${field}\``);
    for (const term of TERMS) expect(prompt).not.toContain(term);
  });
  it("sends one invoice's text as the one user message", () => {
    const request = extractionRequest("INVOICE TEXT", prompt, "a-model");
    expect(request.messages).toEqual([{ role: "user", content: "INVOICE TEXT" }]);
    expect(request.system).toBe(prompt.trim());
  });
});

describe("the check on the reply", () => {
  it("accepts a reply that matches the schema", () => {
    expect(checkReply(JSON.stringify(label))).toEqual({ status: "ok", fields: label });
  });
  it("accepts a total that is wrong: the schema checks shape, not value", () => {
    expect(checkReply(JSON.stringify({ ...label, amountCents: label.subtotalCents })).status).toBe("ok");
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

describe("one call for one invoice", () => {
  it("returns needs_review on a failed check, and does not retry", async () => {
    const { client, calls } = fake("I could not read this invoice.");
    const { result, record } = await extractInvoice(client, "INVOICE TEXT", prompt, "a-model");
    expect(result.status).toBe("needs_review");
    expect(record.reply).toBe("I could not read this invoice.");
    expect(calls).toHaveLength(1);
  });
  it("gives each of the 15 invoices' text to the model unchanged", async () => {
    for (const c of golden.cases) {
      if (c.kind !== "extraction") continue;
      const text = readFileSync(c.document, "utf8");
      expect(text).toContain(c.invoice);
      const { client, calls } = fake(JSON.stringify(golden.labels.get(c.id)));
      expect((await extractInvoice(client, text, prompt, "a-model")).result.status).toBe("ok");
      expect((calls[0] as { messages: { content: string }[] }).messages[0].content).toBe(text);
    }
  });
});
