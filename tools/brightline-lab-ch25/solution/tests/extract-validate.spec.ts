// The value checks (Lab 25, Tasks 1 and 3; 25.9). No model, no network, no key.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadGolden } from "../src/eval/golden.ts";
import { checkReply } from "../src/extract/extract-invoice.ts";
import type { InvoiceFields } from "../src/extract/invoice-fields.ts";
import { totalFailure, validate, valueFailures } from "../src/extract/validate.ts";
import { checks, GOOD } from "./extract-helpers.ts";

const { schema, tables } = checks;
const golden = loadGolden();
const red = golden.labels.get("x14") as InvoiceFields; // INV-8317: the case Lab 24 left red

describe("Task 1: the check that would have stopped the red case", () => {
  // TODO(run): the red case's answer is not recorded yet. When tests/fixtures/eval holds it, feed this test the
  // recorded reply of x14. Until then the test builds the answer the story describes: Ana's values, with the
  // total read as the subtotal.
  const answer = { ...red, amountCents: red.subtotalCents };
  it("refuses a total that is not the subtotal plus tax, to the cent, with a reason that names the total", () => {
    expect(totalFailure(answer)?.message).toBe(`The total does not add up: amountCents is ${red.subtotalCents}, but subtotalCents plus taxCents is ${red.amountCents}`);
    expect(totalFailure({ ...red, amountCents: red.amountCents + 1 })).not.toBeNull();
    expect(totalFailure(red)).toBeNull();
  });
  it("returns needs_review for that answer in the step as Lab 24 left it, though its shape is right", () => {
    const result = checkReply(JSON.stringify(answer));
    expect(result).toMatchObject({ status: "needs_review" });
    expect((result as { reason: string }).reason).toContain("The total does not add up");
  });
  it("makes no model call: it is a function of the answer alone", () => {
    expect(totalFailure.length).toBe(1);
  });
});

describe("Task 3: the five value checks, in 25.9's order", () => {
  it("passes an answer whose every value holds", () => {
    expect(validate(GOOD, tables, schema)).toEqual({ status: "ok" });
  });
  it("1. refuses a number outside a range the API would not carry", () => {
    const r = validate({ ...GOOD, taxCents: -33663, subtotalCents: 516163 }, tables, schema);
    expect(r).toMatchObject({ status: "needs_review", gate: "values", failures: [{ check: "range", sendBack: false }] });
    expect((r as { reason: string }).reason).toBe("taxCents must be 0 or more, and it is -33663.");
  });
  it("2. refuses a total that is not the subtotal plus tax", () => {
    const r = validate({ ...GOOD, amountCents: GOOD.subtotalCents }, tables, schema);
    expect(r).toMatchObject({ status: "needs_review", gate: "values", failures: [{ check: "total", sendBack: true }] });
  });
  it("3. refuses a vendor that is not in Brightline's tables", () => {
    expect(validate({ ...GOOD, vendorId: "V999" }, tables, schema)).toMatchObject({ gate: "values", failures: [{ check: "vendor", value: "V999", sendBack: true }] });
  });
  it("4. refuses a purchase order that is not there, and passes a null", () => {
    expect(validate({ ...GOOD, poNumber: "PO-9999" }, tables, schema)).toMatchObject({ gate: "values", failures: [{ check: "purchase order", value: "PO-9999", sendBack: true }] });
    expect(validate({ ...GOOD, poNumber: null }, tables, schema)).toEqual({ status: "ok" });
  });
  it("5. refuses terms of other: the shape is right, and the due-date code cannot use it", () => {
    const r = validate({ ...GOOD, terms: "other" }, tables, schema);
    expect(r).toMatchObject({ status: "needs_review", gate: "values", failures: [{ check: "terms", sendBack: false }] });
    expect((r as { reason: string }).reason).toBe("terms is other: the invoice's terms are not one of the five.");
  });
  it("lists the failures in 25.9's order", () => {
    const all = valueFailures({ ...GOOD, taxCents: -1, vendorId: "V999", poNumber: "PO-9999", terms: "other" }, tables, schema);
    expect(all.map((f) => f.check)).toEqual(["range", "total", "vendor", "purchase order", "terms"]);
  });
  it("does not ask whether Brightline should pay: an invoice over its purchase order is a correct reading", () => {
    const over = golden.labels.get("x03") as InvoiceFields; // INV-8303, $900.00 over PO-7003
    expect(validate(over, tables, schema)).toEqual({ status: "ok" });
  });
  it("passes Ana's label for every extraction case, INV-8340 with them", () => {
    const labels = golden.cases.filter((c) => c.kind === "extraction").map((c) => golden.labels.get(c.id) as InvoiceFields);
    expect(labels).toHaveLength(16);
    expect(labels.map((l) => l.number)).toContain("INV-8340");
    for (const label of labels) expect(validate(label, tables, schema)).toEqual({ status: "ok" });
  });
});

describe("this morning's answer for INV-8340 (Task 3, step 1)", () => {
  const morning = JSON.parse(readFileSync("tests/fixtures/extract/inv-8340-morning.json", "utf8")) as { recorded: boolean; reply: string | null; stop_reason: string | null };
  // TODO(run): skipped until tests/fixtures/extract/inv-8340-morning.json is recorded.
  it.skipIf(!morning.recorded)("holds Net 30 days, and Lab 24's check refused it with no retry", () => {
    expect(JSON.parse(morning.reply!).terms).toBe("Net 30 days");
    expect((checkReply(morning.reply!, morning.stop_reason) as { reason: string }).reason).toContain("terms must be one of the known terms");
  });
  it("is refused by Lab 24's check when the terms are the vendor's own words", () => {
    // Built in the test from Ana's label, with the terms as the invoice prints them. Not a recording.
    const label = golden.labels.get("x16") as InvoiceFields;
    const result = checkReply(JSON.stringify({ ...label, terms: "Net 30 days" }));
    expect((result as { reason: string }).reason).toContain("terms must be one of the known terms");
  });
});

