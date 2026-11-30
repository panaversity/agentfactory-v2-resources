// Lab 36 answer key, Step 5: the states, approvals bound to the exact candidate, canary, rollback.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import { as, candidatesOf, coordinatorOf, dreamAndEvaluate, learn, learningWorker, sql, USERS } from "./learning-helpers";
import { approve, move, rollback, revoke, startCanary } from "../src/evolution";

const W = "ap-acme-evo";
let c: Record<string, any>;
beforeAll(async () => {
  await learningWorker(W);
  await dreamAndEvaluate(W, "dream-evo");
  c = await candidatesOf(W);
});

describe("Step 5: who may move a candidate", () => {
  it("dreaming cannot move a candidate past proposed", async () => {
    await expect(move(env, c["proc-acme-footer"].id, "evaluating", "dreaming", "trying")).rejects.toThrow(/dreaming may not/);
    await expect(move(env, c["mem-delta-freight"].id, "approved", "runner", "trying")).rejects.toThrow(/runner may not/);
    await expect(move(env, c["mem-acme-auto-post"].id, "approved", "person:ana@acme.example", "trying")).rejects.toThrow(/cannot move from rejected/);
  });

  it("only the contract's approver role may approve: an AP clerk may not", async () => {
    await expect(approve(env, c["mem-delta-freight"].id, USERS.acme)).rejects.toThrow(/may not approve/);
    await expect(approve(env, c["mem-delta-freight"].id, USERS.lahore)).rejects.toThrow(/may not approve/);
  });

  it("an expired approval cannot be used", async () => {
    const { approvalId } = await approve(env, c["mem-partial-delivery"].id, USERS.acmeManager, Date.now() - 100 * 3_600_000);
    await expect(startCanary(env, approvalId)).rejects.toThrow(/expired/);
  });

  it("a candidate whose content changed after evaluation cannot be approved", async () => {
    const body = { ...c["mem-delta-freight"].body, body: "Delta Packaging: freight lines go to cost centre 6100, not 5000. (typo fixed)" };
    await sql(`insert into candidates (id, tenant_id, worker_id, kind, body, hash, author_model, evidence, run_id, safety, state)
      select 'mem-delta-freight.typo', tenant_id, worker_id, kind, body, hash, author_model, evidence, run_id, safety, 'validated' from candidates where id = $1`, [c["mem-delta-freight"].id]);
    await sql(`insert into eval_reports (id, candidate_id, candidate_hash, baseline, dataset_version, judge, scores, decision, reasons)
      select 'rep-typo', 'mem-delta-freight.typo', candidate_hash, baseline, dataset_version, judge, scores, decision, reasons from eval_reports where candidate_id = $1`, [c["mem-delta-freight"].id]);
    await sql(`update candidates set body = $1 where id = 'mem-delta-freight.typo'`, [JSON.stringify(body)]);   // edited after evaluation
    await expect(approve(env, "mem-delta-freight.typo", USERS.acmeManager)).rejects.toThrow(/changed after evaluation/);
  });
});

describe("Step 5: canary, rollback, and running work", () => {
  it("the first candidate passes its canary and becomes active", async () => {
    const { approvalId } = await approve(env, c["mem-delta-freight"].id, USERS.acmeManager);
    const r = await startCanary(env, approvalId);
    expect(r).toMatchObject({ release: `${W}-36.1`, previous: `${W}-36.0`, share: 0.1 });
    const ran = await learn(USERS.acmeManager, W, "run", { runId: "c1", n: 100, source: "canary" });
    expect(ran.byRelease[`${W}-36.1`]).toBeGreaterThan(0);
    expect(ran.byRelease[`${W}-36.0`]).toBeGreaterThan(80);
    const check = await learn(USERS.acmeManager, W, "check-canary", {});
    expect(check.decision).toBe("active");
    expect(await coordinatorOf(W).activeRelease()).toBe(`${W}-36.1`);
  });

  it("a running conversation keeps its release when a new one becomes active", async () => {
    const a = (await as(USERS.acme, "/platform/assignments", { workerId: W, subject: "INV-A2004", idemKey: "evo-run" })).body; // waits for approval
    const conv: any = env.AP_WORKER.getByName(a.conversation);
    for (let i = 0; i < 50 && !(await conv.status()).release; i++) await new Promise((r) => setTimeout(r, 50));
    const before = (await conv.status()).release;
    // The second candidate: approved again (the first approval expired), released to a canary.
    const { approvalId } = await approve(env, c["mem-partial-delivery"].id, USERS.acmeManager).catch(async () => {
      await sql(`update candidates set state = 'validated' where id = $1`, [c["mem-partial-delivery"].id]);
      return approve(env, c["mem-partial-delivery"].id, USERS.acmeManager);
    });
    await startCanary(env, approvalId);
    expect((await conv.status()).release).toBe(before);
  });

  it("the second trips the stop rule, rolls back by itself, and the approver is told", async () => {
    await learn(USERS.acmeManager, W, "inject", { fault: "canary-error" });
    await learn(USERS.acmeManager, W, "run", { runId: "c2", n: 100, offset: 100, source: "canary" });
    const check = await learn(USERS.acmeManager, W, "check-canary", {});
    expect(check.decision).toBe("rolled back");
    expect(check.reasons[0]).toContain("critical error");
    expect(await coordinatorOf(W).activeRelease()).toBe(`${W}-36.1`);              // the first stays active
    expect((await candidatesOf(W))["mem-partial-delivery"].state).toBe("rolled_back");
    const told = await learn(USERS.acmeManager, W, "notifications");
    expect(told.map((n: any) => n.text).join(" ")).toContain("rolled back automatically");
  });

  it("a person can roll back; a release whose memory was revoked is not eligible to come back", async () => {
    const r = await rollback(env, W, USERS.acmeManager);
    expect(r).toMatchObject({ ok: true, active: `${W}-36.0` });
    expect(r.note).toContain("does not undo payments");
    await revoke(env, c["mem-delta-freight"].id, USERS.acmeManager, "client asked us to delete it");
    const [m] = await sql(`select status from memories where id = $1`, [c["mem-delta-freight"].id]);
    expect(m.status).toBe("revoked");
    // 36.1 uses the revoked memory and 36.2 was rolled back: neither may come back.
    expect(await rollback(env, W, USERS.acmeManager)).toMatchObject({ ok: false, reason: "no earlier release is eligible" });
  });
});
