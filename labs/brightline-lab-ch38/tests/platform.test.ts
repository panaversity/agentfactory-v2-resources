// Lab 35 answer key: the five failure tests from spec-platform.md, and the contract (Step 4).
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import { as, createWorker, decisions, finishAssignment, sql, USERS } from "./platform-helpers";
import { untilWaiting, postsFor } from "./helpers";
import { authorize } from "../src/contract";

beforeAll(async () => {
  await createWorker(USERS.acmeManager, "ap-acme", "ap-rc-3-acme");
  await createWorker(USERS.lahore, "ap-lahore-foods", "ap-rc-3-lahore");
});

describe("spec-platform.md failure tests", () => {
  it("1. an Acme user cannot list, start or suspend a Lahore Foods worker", async () => {
    expect((await as(USERS.acme, "/platform/workers")).body.map((w: any) => w.id)).toEqual(["ap-acme"]);
    expect((await as(USERS.acme, "/platform/workers/ap-lahore-foods")).status).toBe(404);
    expect((await as(USERS.acme, "/platform/workers/ap-lahore-foods/suspend", {})).status).toBe(404);
    expect((await as(USERS.acme, "/platform/assignments", { workerId: "ap-lahore-foods", subject: "INV-L2001", idemKey: "x1" })).status).toBe(404);
    expect((await sql(`select status from platform_workers where id = 'ap-lahore-foods'`))[0].status).toBe("active");
    expect((await decisions("route:control-plane:suspend")).length).toBeGreaterThan(0);
    expect((await as(null, "/platform/workers")).status).toBe(401);
  });

  it("2. a suspended worker refuses new assignments and stops at its next consequential step", async () => {
    await createWorker(USERS.acmeManager, "ap-acme-2", "ap-rc-3-acme");
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme-2", subject: "INV-A2004", idemKey: "s2" })).body; // $880: waits for approval
    await untilWaiting(a.conversation);
    await as(USERS.acmeManager, "/platform/workers/ap-acme-2/suspend", { reason: "test 2" });
    expect((await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme-2", subject: "INV-A2005", idemKey: "s3" })).status).toBe(409);
    const { answer } = await import("./helpers");
    const pending = (await (env.AP_WORKER.getByName(a.conversation) as any).status()).approvals[0];
    await answer(pending.link, true);
    expect((await finishAssignment(a)).text).toContain("revoked");
    expect(await postsFor("INV-A2004")).toHaveLength(0);
  });

  it("3. a new worker version does not change a conversation already running", async () => {
    await createWorker(USERS.acmeManager, "ap-acme-3", "ap-rc-3-acme");
    await sql(`insert into contracts values ('ap-rc-4-acme-strict', 'acme', $1)`, [JSON.stringify({ role: "accounts-payable", serves: ["acme"],
      tools: ["lookup_invoice", "match_po", "request_approval", "post_invoice"], processes: [],
      limits: { payment_per_invoice_usd: 100, payments_per_day_usd: 1000, model_spend_per_month_usd: 10 }, approval_required: [], data_class: "business" })]);
    const old = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme-3", subject: "INV-A2001", idemKey: "v1" })).body; // $420, v1
    await as(USERS.acmeManager, "/platform/workers/ap-acme-3/versions", { contractId: "ap-rc-4-acme-strict" });
    expect((await finishAssignment(old)).text).toContain("posted");                      // still v1: limit $5,000
    const next = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme-3", subject: "INV-A2005", idemKey: "v2" })).body; // $312, v2
    expect(next.worker_version).toBe(2);
    expect((await finishAssignment(next)).text).toContain("over the $100 limit");
  });

  it("4. the same assignment sent twice creates one assignment", async () => {
    const send = () => as(USERS.acme, "/platform/assignments", { workerId: "ap-acme", subject: "INV-A2005", idemKey: "same-key" });
    const [a, b] = [await send(), await send()];
    expect(a.body.id).toBe(b.body.id);
    expect([a.body.created, b.body.created]).toEqual([true, false]);
    expect(await sql(`select id from assignments where idem_key = 'same-key'`)).toHaveLength(1);
  });

  it("5. every model call in a run has a usage row with all three IDs", async () => {
    const a = (await as(USERS.lahore, "/platform/assignments", { workerId: "ap-lahore-foods", subject: "INV-L2004", idemKey: "u5" })).body;
    await finishAssignment(a);
    const calls = await (env.AP_WORKER.getByName(a.conversation) as any).usage();
    const rows = await sql(`select * from usage where assignment_id = $1`, [a.id]);
    expect(rows.length).toBe(calls.reduce((s: number, c: any) => s + c.calls, 0));
    for (const r of rows) expect([r.tenant_id, r.worker_id, r.assignment_id, r.correlation_id].every(Boolean)).toBe(true);
  });
});

describe("the role contract in code (Step 4)", () => {
  const acme = { tenantId: "acme", workerId: "ap-acme", workerVersion: 1 };
  it("a $6,000 invoice is refused for Acme with a clear reason, before Ana is asked", async () => {
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme", subject: "INV-A2003", idemKey: "c6000" })).body;
    expect((await finishAssignment(a)).text).toContain("over the $5000 limit per invoice");
    expect((await (env.AP_WORKER.getByName(a.conversation) as any).status()).approvals).toHaveLength(0);
  });
  it("a $1,500 invoice needs approval", async () => {
    expect(await authorize(env, { kind: "tool", name: "post_invoice", tenantId: "acme", amountUsd: 1500 }, acme))
      .toEqual({ result: "needs_approval", reason: "needs approval by ap-manager first (over $500)" });
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: "ap-acme", subject: "INV-A2002", idemKey: "c1500" })).body;
    expect((await untilWaiting(a.conversation)).amount).toBe("1500.00");
  });
  it("Lahore Foods' lower limit refuses what Acme's allows", async () => {
    const lahore = { tenantId: "lahore-foods", workerId: "ap-lahore-foods", workerVersion: 1 };
    expect((await authorize(env, { kind: "tool", name: "post_invoice", tenantId: "lahore-foods", amountUsd: 2500, approved: true }, lahore)).result).toBe("deny");
    expect((await authorize(env, { kind: "tool", name: "post_invoice", tenantId: "acme", amountUsd: 2500, approved: true }, acme)).result).toBe("allow");
  });
  it("a process or a tool not in the contract is refused, and recorded", async () => {
    expect((await authorize(env, { kind: "process", name: "pay-everyone@1", tenantId: "acme" }, acme)).result).toBe("deny");
    expect((await authorize(env, { kind: "tool", name: "wire_money", tenantId: "acme" }, acme)).reason).toBe("wire_money is not in this worker's contract");
    expect((await decisions("tool:wire_money")).length).toBeGreaterThan(0);
  });
});
