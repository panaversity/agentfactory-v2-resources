// The morning job's extraction step (Lab 24, Task 2, and Lab 25, Tasks 3 and 4), on the portal's tables in
// memory and a fake model client. No model, no network, no key. Every response here is built in the test.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ApiResponse, ExtractionRequest } from "../../../src/extract/gates.ts";
import { runMorningExtraction } from "../src/extraction.ts";
import { ANA, memoryDb, NOW, portal } from "./helpers.ts";

const schema = JSON.parse(readFileSync(new URL("../../../schemas/invoice-extraction.schema.json", import.meta.url), "utf8"));
const FIELDS = { number: "INV-8301", vendorId: "V001", invoiceDate: "2027-02-01", terms: "Net 30", poNumber: "PO-7001", subtotalCents: 448837, taxCents: 33663, amountCents: 482500 };
const refOf = (request: ExtractionRequest) => /invoice (\S+)\. Call/.exec(String(request.messages[0].content))![1];
const asked = (request: ExtractionRequest) => request.messages.length > 1;
const asks = (ref: string): ApiResponse => ({ stop_reason: "tool_use", content: [{ type: "tool_use", id: `toolu_${ref}`, name: "get_invoice", input: { invoice_number: ref } }] });
const says = (text: string, stop = "end_turn"): ApiResponse => ({ stop_reason: stop, content: [{ type: "text", text }] });
/** A model that asks for the invoice, then answers with what `answer` gives for it. */
const client = (answer: (ref: string, request: ExtractionRequest) => ApiResponse) => {
  const calls: ExtractionRequest[] = [];
  return { calls, messages: { create: async (request: ExtractionRequest) => { calls.push(request); return asked(request) ? answer(refOf(request), request) : asks(refOf(request)); } } };
};
type Db = ReturnType<typeof memoryDb>["db"];
const waiting = async (db: Db, ref: string, text: string, tenant = "org_brightline") =>
  db.addInboxInvoice({ tenant_id: tenant, invoice_ref: ref, text, received_at: NOW.toISOString(), read_at: null });
const known = async (db: Db, tenant = "org_brightline") => { await db.addKnownRecord(tenant, "vendor", "V001"); await db.addKnownRecord(tenant, "purchase_order", "PO-7001"); };
const deps = (c: ReturnType<typeof client>, db: Db) => ({ client: c, prompt: "Read the invoice.", schema, model: "a-model", db, now: NOW });

describe("the extraction step, before the 7:10 session", () => {
  it("reads each new invoice once, through get_invoice, and stores ok with the fields and the due date", async () => {
    const data = memoryDb();
    await known(data.db);
    await waiting(data.db, "scan-001.txt", "INVOICE INV-8301 ...");
    const c = client(() => says(JSON.stringify(FIELDS)));
    expect(await runMorningExtraction(deps(c, data.db))).toEqual({ read: 1, ok: 1, needsReview: 0 });
    expect(data.rows("invoice_extractions")).toMatchObject([{ tenant_id: "org_brightline", ny_date: "2027-04-05", invoice_ref: "scan-001.txt", status: "ok", gate: "", reason: "" }]);
    expect(JSON.parse(String(data.rows("invoice_extractions")[0].fields))).toEqual({ ...FIELDS, dueDate: "2027-03-03" });
    expect(await runMorningExtraction(deps(c, data.db))).toEqual({ read: 0, ok: 0, needsReview: 0 });
    expect(c.calls).toHaveLength(2); // one that asks for the invoice, one that answers
    expect(JSON.stringify(c.calls[0])).not.toContain("INVOICE INV-8301");
    expect(JSON.stringify(c.calls[1].messages.at(-1))).toContain("INVOICE INV-8301");
  });
  it("stores needs_review with the gate and the reason, and never reads the invoice again", async () => {
    const data = memoryDb();
    await known(data.db);
    await waiting(data.db, "scan-002.txt", "INVOICE ...");
    const c = client(() => says(JSON.stringify({ ...FIELDS, terms: "other" })));
    expect(await runMorningExtraction(deps(c, data.db))).toEqual({ read: 1, ok: 0, needsReview: 1 });
    const row = data.rows("invoice_extractions")[0];
    expect([row.status, row.gate, row.fields]).toEqual(["needs_review", "values", null]);
    expect(String(row.reason)).toContain("terms is other");
    await runMorningExtraction(deps(c, data.db));
    expect(c.calls).toHaveLength(2);
  });
  it("stores needs_review when the call itself fails, and still reads the next invoice", async () => {
    const data = memoryDb();
    await known(data.db);
    await waiting(data.db, "a.txt", "FIRST");
    await waiting(data.db, "b.txt", "SECOND");
    const c = client((ref) => { if (ref === "a.txt") throw new Error("overloaded"); return says(JSON.stringify(FIELDS)); });
    expect(await runMorningExtraction(deps(c, data.db))).toEqual({ read: 2, ok: 1, needsReview: 1 });
  });
  it("checks the vendor against the company's own records, and no other company's", async () => {
    const data = memoryDb();
    await known(data.db, "org_cedar");
    await waiting(data.db, "scan-004.txt", "INVOICE ...");
    const c = client(() => says(JSON.stringify(FIELDS)));
    expect(await runMorningExtraction(deps(c, data.db))).toEqual({ read: 1, ok: 0, needsReview: 1 });
    expect(data.rows("invoice_extractions")[0]).toMatchObject({ gate: "values" });
  });
});

describe("the report's count by gate (Lab 25, Task 4, step 6)", () => {
  it("shows every invoice in exactly one line: passed, or the first gate that stopped it, with its reason", async () => {
    const p = await portal();
    await known(p.data.db);
    for (const ref of ["passes.txt", "declined.txt", "no-json.txt", "wrong-total.txt"]) await waiting(p.data.db, ref, "INVOICE ...");
    await waiting(p.data.db, "cedar-001.txt", "INVOICE ...", "org_cedar");
    const c = client((ref) => ref === "declined.txt" ? { stop_reason: "refusal", content: [] }
      : ref === "no-json.txt" ? says("I could not read <b>this</b> invoice.")
      : ref === "wrong-total.txt" ? says(JSON.stringify({ ...FIELDS, amountCents: FIELDS.subtotalCents, terms: "other" }))
      : says(JSON.stringify(FIELDS)));
    await runMorningExtraction(deps(c, p.data.db));
    const b = p.browser();
    await b.signInAs(ANA);
    const home = await (await b.go("GET", "/")).text();
    expect(home).toContain("Invoices read before the triage, 2027-04-05: 4 read, 3 need review by the AP expert, not done");
    expect(home).toContain("Passed all three gates: 1");
    expect(home).toContain("Stopped at the gate &quot;stop reason&quot;: 1");
    expect(home).toContain("Stopped at the gate &quot;schema&quot;: 1");
    expect(home).toContain("Stopped at the gate &quot;values&quot;: 1");
    expect(home).toContain("declined.txt: The model declined to answer");
    expect(home).toContain("wrong-total.txt: The total does not add up");
    expect(home).not.toContain("<b>this</b>");
    expect(home).not.toContain("cedar-001.txt");
    expect(home.match(/wrong-total\.txt/g)).toHaveLength(1); // counted once, though two value checks failed
  });
});
