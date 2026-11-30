// The month-end review as a workflow (Lab 27, Task 1). No model, no network, no key.
// Every model answer here is built by the test itself. None is a recording.
import { describe, expect, it } from "vitest";
import { branchOf, JUDGE_TOOLS, readDecision, runWorkflow, STEPS, TURNS_PER_INVOICE } from "../src/workflows/month-end.ts";
import { connector, decide, deps, scriptedMessages, search, TWO_INVOICES, use } from "./architecture-helpers.ts";

describe("the order is a line of code", () => {
  it("runs the same code steps in the same order for every invoice", async () => {
    const { client } = scriptedMessages(TWO_INVOICES);
    const c = connector();
    const d = deps(client, c.runTool);
    const r = await runWorkflow(d);
    expect(r.stop).toBe("done");
    expect(d.recorder.spans.map((s) => `${s.started_by} ${s.kind} ${s.kind === "tool" ? s.name : ""} ${s.invoice ?? ""}`.replace(/ +/g, " ").trim())).toEqual([
      "code tool list_open_invoices",
      "code tool find_vendor INV-8316", "code tool get_purchase_order INV-8316", "code model INV-8316", "model tool search_policy INV-8316", "code model INV-8316",
      "code tool find_vendor INV-8317", "code tool get_purchase_order INV-8317", "code model INV-8317",
    ]);
    expect(d.recorder.spans.filter((s) => s.kind === "tool" && s.started_by === "code").map((s) => s.step)).toEqual([STEPS.list, STEPS.vendor, STEPS.po, STEPS.vendor, STEPS.po]);
  });
  it("takes the invoices in the order of their numbers, whatever order the connector lists them in", async () => {
    const page = JSON.stringify({ invoices: [{ invoice_number: "INV-8317", vendor_id: "V004", amount_cents: 92000 }, { invoice_number: "INV-8316", vendor_id: "V002", amount_cents: 38900 }], next_page: null });
    const { client } = scriptedMessages(TWO_INVOICES);
    const r = await runWorkflow(deps(client, connector((name) => (name === "list_open_invoices" ? { ok: true, text: page } : undefined)).runTool));
    expect(r.review.map((e) => e.invoice)).toEqual(["INV-8316", "INV-8317"]);
  });
  it("reads every page of the open invoices before it starts", async () => {
    const pages: Record<string, string> = {
      first: JSON.stringify({ invoices: [{ invoice_number: "INV-8316", vendor_id: "V002", amount_cents: 38900 }], next_page: "p2" }),
      p2: JSON.stringify({ invoices: [{ invoice_number: "INV-8317", vendor_id: "V004", amount_cents: 92000 }], next_page: null }),
    };
    const { client } = scriptedMessages(TWO_INVOICES);
    const c = connector((name, input) => (name === "list_open_invoices" ? { ok: true, text: pages[String(input.page ?? "first")] } : undefined));
    const r = await runWorkflow(deps(client, c.runTool));
    expect(c.calls.filter((x) => x.name === "list_open_invoices").map((x) => x.input.page)).toEqual([null, "p2"]);
    expect(r.review).toHaveLength(2);
  });
});

describe("the step the model keeps", () => {
  it("is one conversation for one invoice, with search_policy as its only tool and a prompt for its branch", async () => {
    const { client, requests } = scriptedMessages(TWO_INVOICES);
    await runWorkflow(deps(client, connector().runTool));
    expect(requests).toHaveLength(3);
    for (const q of requests) expect(q.tools?.map((t) => (t as { name: string }).name)).toEqual(JUDGE_TOOLS);
    expect(requests.map((q) => q.system)).toEqual(["NO-PO PROMPT", "NO-PO PROMPT", "WITH-PO PROMPT"]);
    // The second invoice's conversation starts new: nothing of the first invoice is in it.
    expect(requests[2].messages).toHaveLength(1);
    expect(JSON.stringify(requests[2].messages)).not.toContain("INV-8316");
    expect(JSON.stringify(requests[2].messages)).toContain("INV-8317");
  });
  it("runs no tool but its own, whatever name the model writes", async () => {
    const { client } = scriptedMessages([[use("toolu_x", "find_vendor", { vendor_id: "V009" })], [decide("ok", "Fine.")], [decide("ok", "Fine.")]]);
    const c = connector();
    const d = deps(client, c.runTool);
    await runWorkflow(d);
    expect(c.calls.filter((x) => x.name === "find_vendor").map((x) => x.input.vendor_id)).toEqual(["V002", "V004"]); // code's two lookups, and no third
    expect(d.recorder.spans.some((s) => s.started_by === "model" && s.name === "find_vendor")).toBe(false);
  });
  it("stops at its own turn limit, and code does not accept that as a decision", async () => {
    const { client, requests } = scriptedMessages([[search("toolu_a", "again")]], { forever: true });
    const r = await runWorkflow(deps(client, connector((name) => (name === "list_open_invoices" ? { ok: true, text: JSON.stringify({ invoices: [{ invoice_number: "INV-8316", vendor_id: "V002", amount_cents: 38900 }], next_page: null }) } : undefined)).runTool));
    expect(requests).toHaveLength(TURNS_PER_INVOICE);
    expect(r.review).toEqual([{ invoice: "INV-8316", decision: "needs_review", reason: expect.stringContaining(`turn limit of ${TURNS_PER_INVOICE}`) }]);
  });
  it("marks an answer that is not the JSON it asks for as needs_review", async () => {
    const { client } = scriptedMessages([[{ type: "text", text: "It looks fine to me." } as never], [decide("ok", "It matches.")]]);
    const r = await runWorkflow(deps(client, connector().runTool));
    expect(r.review[0]).toMatchObject({ invoice: "INV-8316", decision: "needs_review" });
    expect(readDecision('Here it is: {"decision": "problem", "reason": "No PO (po-matching.md:9)."}')).toEqual({ decision: "problem", reason: "No PO (po-matching.md:9)." });
    expect(readDecision('{"decision": "maybe", "reason": "x"}')).toBeUndefined();
  });
});

describe("an invoice no branch covers", () => {
  const unusual = JSON.stringify({ invoices: [{ invoice_number: "INV-8344", vendor_id: "V011", invoice_date: "2027-04-28", due_date: "2027-05-28", amount_cents: 186000 }], next_page: null });
  it("is marked needs_review with no model call, and waits for Ana Morales", async () => {
    const { client, requests } = scriptedMessages([]);
    const d = deps(client, connector((name) => (name === "list_open_invoices" ? { ok: true, text: unusual } : undefined)).runTool);
    const r = await runWorkflow(d);
    expect(requests).toHaveLength(0);
    expect(r.review).toEqual([{ invoice: "INV-8344", decision: "needs_review", reason: expect.stringMatching(/No branch of the workflow covers this invoice: the vendor lookup for V011 failed.*Ana Morales/) }]);
    expect(d.recorder.spans.map((s) => s.name)).toEqual(["list_open_invoices", "find_vendor", "get_purchase_order"]); // the record of what was tried
    // TODO(editor): decision E13. The check passes an invoice marked needs_review, because it has an entry.
    expect(r.failures).toEqual([]);
  });
  it("is decided by code from the two lookups, never by the model", () => {
    const inv = { invoice_number: "INV-8317", vendor_id: "V004", invoice_date: "", due_date: null, amount_cents: 1 };
    const ok = { ok: true, text: "{}" };
    expect(branchOf(inv, ok, { ok: true, text: JSON.stringify({ vendor_id: "V004" }) })).toEqual({ kind: "with_purchase_order" });
    expect(branchOf(inv, ok, { ok: false, text: "No purchase order for INV-8317. Policy: ..." })).toEqual({ kind: "no_purchase_order" });
    expect(branchOf(inv, ok, { ok: false, text: "The connector timed out." }).kind).toBe("none");
    expect(branchOf(inv, ok, { ok: true, text: JSON.stringify({ vendor_id: "V009" }) }).kind).toBe("none");
    expect(branchOf(inv, { ok: false, text: "No vendor" }, ok).kind).toBe("none");
  });
});

describe("the check, after the last invoice", () => {
  it("passes a review whose problem carries a line the search returned", async () => {
    const { client } = scriptedMessages(TWO_INVOICES);
    const r = await runWorkflow(deps(client, connector().runTool));
    expect(r.failures).toEqual([]);
    expect(r.answer).toContain('"invoice": "INV-8316"');
  });
  it("fails a problem whose line no tool result holds", async () => {
    const { client } = scriptedMessages([[decide("problem", "It has no purchase order (docs/policies/po-matching.md:14).")], [decide("ok", "It matches.")]]);
    const r = await runWorkflow(deps(client, connector().runTool));
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0]).toContain("INV-8316");
  });
});
