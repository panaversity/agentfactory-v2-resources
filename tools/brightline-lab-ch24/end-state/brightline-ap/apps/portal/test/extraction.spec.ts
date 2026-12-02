// The morning job's extraction step (Lab 24, Task 2), on the portal's tables in memory and a fake model
// client. No model, no network, no key.
import { describe, expect, it } from "vitest";
import { runMorningExtraction } from "../src/extraction.ts";
import { ANA, memoryDb, NOW, portal } from "./helpers.ts";

const FIELDS = { number: "INV-8301", vendorId: "V001", invoiceDate: "2027-02-01", terms: "Net 30", poNumber: "PO-7001", subtotalCents: 448837, taxCents: 33663, amountCents: 482500 };
const client = (reply: (text: string) => string) => {
  const calls: string[] = [];
  return { calls, messages: { create: async (p: { messages: { content: string }[] }) => { calls.push(p.messages[0].content); return { content: [{ type: "text", text: reply(p.messages[0].content) }], stop_reason: "end_turn" }; } } };
};
const waiting = async (db: ReturnType<typeof memoryDb>["db"], ref: string, text: string, tenant = "org_brightline") =>
  db.addInboxInvoice({ tenant_id: tenant, invoice_ref: ref, text, received_at: NOW.toISOString(), read_at: null });

describe("the extraction step, before the 7:10 session (Lab 24, Task 2)", () => {
  it("reads each new invoice once, and stores ok with the fields", async () => {
    const data = memoryDb();
    await waiting(data.db, "scan-001.txt", "INVOICE INV-8301 ...");
    const c = client(() => JSON.stringify(FIELDS));
    const deps = { client: c, prompt: "Read the invoice.", model: "a-model", db: data.db, now: NOW };
    expect(await runMorningExtraction(deps)).toEqual({ read: 1, ok: 1, needsReview: 0 });
    expect(data.rows("invoice_extractions")).toMatchObject([{ tenant_id: "org_brightline", ny_date: "2027-04-05", invoice_ref: "scan-001.txt", status: "ok", reason: "" }]);
    expect(JSON.parse(String(data.rows("invoice_extractions")[0].fields))).toEqual(FIELDS);
    expect(await runMorningExtraction(deps)).toEqual({ read: 0, ok: 0, needsReview: 0 });
    expect(c.calls).toHaveLength(1);
  });
  it("stores needs_review with the reason on a failed check, and does not retry", async () => {
    const data = memoryDb();
    await waiting(data.db, "scan-002.txt", "INVOICE ...");
    const c = client(() => JSON.stringify({ ...FIELDS, terms: "Net 30 days" }));
    const deps = { client: c, prompt: "Read the invoice.", model: "a-model", db: data.db, now: NOW };
    expect(await runMorningExtraction(deps)).toEqual({ read: 1, ok: 0, needsReview: 1 });
    const row = data.rows("invoice_extractions")[0];
    expect([row.status, row.fields]).toEqual(["needs_review", null]);
    expect(String(row.reason)).toContain("terms must be one of the known terms");
    await runMorningExtraction(deps);
    expect(c.calls).toHaveLength(1);
  });
  it("stores needs_review when the call itself fails, and still reads the next invoice", async () => {
    const data = memoryDb();
    await waiting(data.db, "a.txt", "FIRST");
    await waiting(data.db, "b.txt", "SECOND");
    const c = client((text) => { if (text === "FIRST") throw new Error("overloaded"); return JSON.stringify(FIELDS); });
    expect(await runMorningExtraction({ client: c, prompt: "p", model: "m", db: data.db, now: NOW })).toEqual({ read: 2, ok: 1, needsReview: 1 });
  });
  it("lists every needs_review for the AP expert on the company's page, and no other company's", async () => {
    const p = await portal();
    await waiting(p.data.db, "scan-003.txt", "INVOICE ...");
    await waiting(p.data.db, "cedar-001.txt", "INVOICE ...", "org_cedar");
    await runMorningExtraction({ client: client(() => "I could not read <b>this</b> invoice."), prompt: "p", model: "m", db: p.data.db, now: NOW });
    const b = p.browser();
    await b.signInAs(ANA);
    const home = await (await b.go("GET", "/")).text();
    expect(home).toContain("Invoices read before the triage, 2027-04-05: 1 read, 1 needs review by the AP expert, not done");
    expect(home).toContain("scan-003.txt: The reply is not one JSON object.");
    expect(home).not.toContain("cedar-001.txt");
  });
});
