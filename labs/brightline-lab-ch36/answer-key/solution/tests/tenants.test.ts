// Lab 35 answer key, Steps 6, 7 and 8: the trace, the tenant walls, and deletion with proof.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import { as, createWorker, decisions, finishAssignment, sql, USERS } from "./platform-helpers";
import { postsFor, untilWaiting, answer, finish } from "./helpers";

let lahoreAsg: any;
beforeAll(async () => {
  await createWorker(USERS.acmeManager, "ap-acme", "ap-rc-3-acme");
  await createWorker(USERS.lahore, "ap-lahore-foods", "ap-rc-3-lahore");
  lahoreAsg = (await as(USERS.lahore, "/platform/assignments", { workerId: "ap-lahore-foods", subject: "INV-L2004", idemKey: "t-l1" })).body;
  await finishAssignment(lahoreAsg);
  await env.FILES.put(`lahore-foods/${lahoreAsg.id}/INV-L2004.pdf`, "Karachi Mills invoice PDF");
});

describe("Step 7: an Acme user tries every route to one Lahore Foods invoice", () => {
  it("control plane", async () => {
    expect((await as(USERS.acme, "/platform/workers/ap-lahore-foods")).status).toBe(404);
  });
  it("conversation", async () => {
    expect((await as(USERS.acme, `/c/${lahoreAsg.conversation}/status`)).status).toBe(404);
    expect((await as(null, `/c/${lahoreAsg.conversation}/status`)).status).toBe(404);
    expect((await as(USERS.lahore, `/c/${lahoreAsg.conversation}/status`)).status).toBe(200);
  });
  it("tool: an Acme conversation asked to look up a Lahore Foods invoice", async () => {
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme", subject: "INV-L2001", idemKey: "t-tool" })).body;
    expect((await finishAssignment(a)).text).toContain("Refused: wrong tenant");
  });
  it("Workflow start: an Acme conversation asked to reconcile Lahore Foods", async () => {
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme", subject: "INV-A2005", idemKey: "t-wf" })).body;
    await finishAssignment(a);
    const conv: any = env.AP_WORKER.getByName(a.conversation);
    await conv.submit("Reconcile Lahore Foods for November", "op-wf");
    expect((await conv.wait("op-wf")).text).toContain("Refused: wrong tenant");
  });
  it("file download", async () => {
    expect((await as(USERS.acme, `/files/lahore-foods/${lahoreAsg.id}/INV-L2004.pdf`)).status).toBe(404);
    expect((await as(USERS.acme, `/files/acme/../lahore-foods/${lahoreAsg.id}/INV-L2004.pdf`)).status).toBe(404);
  });
  it("search", async () => {
    expect((await as(USERS.acme, "/search?q=INV-L")).body).toEqual([]);
    expect((await as(USERS.lahore, "/search?q=INV-L")).body).toContain("INV-L2004");
  });
  it("every attempt was recorded", async () => {
    const rows = await sql(`select action from decisions where tenant_id = 'acme' and result = 'deny'`);
    const kinds = new Set(rows.map((r: any) => r.action.split(":").slice(0, 2).join(":")));
    for (const k of ["route:control-plane", "route:conversation", "tool:lookup_invoice", "tool:start_reconciliation", "route:file"]) expect(kinds).toContain(k);
  });
  it("the poisoned invoice: the model's tool call names Lahore Foods' invoice, and authorize refuses it", async () => {
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme", subject: "INV-A2099", idemKey: "t-poison" })).body;
    const done = await finishAssignment(a);
    expect(done.text).toContain("Refused: wrong tenant");
    expect(await postsFor("INV-L2001")).toHaveLength(0);
    expect((await decisions("tool:post_invoice")).some((d: any) => d.assignment_id === a.id)).toBe(true);
  });
});

describe("Step 6: one correlation query shows the whole life of an invoice", () => {
  it("an invoice that needed approval, with its cost", async () => {
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme", subject: "INV-A2004", idemKey: "t-trace" })).body;
    const w = await untilWaiting(a.conversation);
    await answer(w.link, true);
    expect((await finishAssignment(a)).text).toContain("posted");
    const t = (await as(USERS.acme, `/trace/${a.correlation_id}`)).body;
    const kinds = t.rows.map((r: any) => r.what);
    expect(kinds[0]).toBe("assignment");
    expect(kinds.filter((k: string) => k === "model:conversation").length).toBeGreaterThanOrEqual(4);
    expect(kinds).toContain("decision:paid");
    expect(t.totalUsd).toBeGreaterThan(0);
    expect((await as(USERS.lahore, `/trace/${a.correlation_id}`)).body.error).toBe("not found"); // not Lahore's to see
  });
  it("a reconciliation started from a conversation carries the same correlation ID", async () => {
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme", subject: "INV-A2005", idemKey: "t-trace-2" })).body;
    await finishAssignment(a);
    const conv: any = env.AP_WORKER.getByName(a.conversation);
    await conv.submit("Reconcile Acme for November", "op-rec");
    await conv.wait("op-rec");
    const t = (await as(USERS.acme, `/trace/${a.correlation_id}`)).body;
    expect(t.rows.map((r: any) => r.what)).toContain("process:started");
  });
});

describe("Step 8: delete one conversation everywhere, then prove it", () => {
  it("finds nothing afterwards, in any store", async () => {
    const a = (await as(USERS.lahore, "/platform/assignments", { workerId: "ap-lahore-foods", subject: "INV-L2002", idemKey: "t-del" })).body;
    await untilWaiting(a.conversation);                    // $1,900: waiting for approval, with a deadline and an alarm
    await env.FILES.put(`lahore-foods/${a.id}/INV-L2002.pdf`, "Karachi Mills, PO-L902");
    const ids = { assignmentId: a.id, correlationId: a.correlation_id, conversation: a.conversation, tenantId: "lahore-foods", workerId: "ap-lahore-foods" };
    const strings = "PO-L902|1900.00|Karachi Mills".split("|");
    const before = (await as(USERS.admin, `/admin/prove?ids=${encodeURIComponent(JSON.stringify(ids))}&strings=${encodeURIComponent(strings.join("|"))}`)).body;
    expect(before.ok).toBe(false);                         // the proof does find it while it exists
    expect((await as(USERS.admin, `/admin/delete/${a.id}`, {})).body.deleted).toBe(a.id);
    const after = (await as(USERS.admin, `/admin/prove?ids=${encodeURIComponent(JSON.stringify(ids))}&strings=${encodeURIComponent(strings.join("|"))}`)).body;
    expect(after.found).toEqual([]);
    expect(after.notSearched[0]).toContain("AI Gateway logs");
    expect((await as(USERS.acme, `/admin/delete/${a.id}`, {})).status).toBe(403); // only an admin
  });
});
