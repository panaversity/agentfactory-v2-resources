// Lab 36 answer key, Steps 7 and 8: the learning budget, the stop rules, and the autonomy report.
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { coordinatorOf, dreamAndEvaluate, evaluate, learn, learningWorker, sql, USERS } from "./learning-helpers";
import { hashOf } from "../src/evolution";
import { thisMonth } from "../src/learning";

describe("Step 7: learning spends from its own budget", () => {
  it("every dreaming and evaluation call reserves first and is recorded as learning", async () => {
    const W = "ap-acme-budget";
    await learningWorker(W);
    await dreamAndEvaluate(W, "dream-b1");
    const rows = await sql(`select activity, model, cost_usd from usage where worker_id = $1 and kind = 'learning'`, [W]);
    expect(rows.filter((r: any) => r.activity === "reflect")).toHaveLength(3);
    expect(rows.filter((r: any) => r.activity === "judge").length).toBeGreaterThan(0);
    const b = await learn(USERS.acmeManager, W, "budget");
    const spent = rows.reduce((s: number, r: any) => s + Number(r.cost_usd), 0);
    expect(b.spentUsd).toBeCloseTo(spent, 4);
    expect(b.limitUsd).toBe(5);
    const work = await coordinatorOf(W).budget();                 // the work budget is untouched
    expect(work.spentUsd).toBe(0);
  });

  it("when the learning budget is used up, dreaming stops; a safety fix is still evaluated", async () => {
    const W = "ap-acme-spent";
    await learningWorker(W);
    await coordinatorOf(W).setLearningSpent(thisMonth(), 5, 5);
    const out: any = await dreamAndEvaluate(W, "dream-b2");
    expect(out).toMatchObject({ status: "stopped", reason: "the learning budget for the month is used up" });
    const body = { ref: "mem-delta-freight", kind: "memory", memoryKind: "semantic", scope: "supplier", subject: "Delta Packaging",
      body: "Delta Packaging: freight lines go to cost centre 6100, not 5000.", proposedFor: ["H03", "H04"], safety: "wrong cost centre" };
    await sql(`insert into candidates (id, tenant_id, worker_id, kind, body, hash, author_model, evidence, run_id, safety, state)
      values ('fix-cost-centre.a', 'acme', $1, 'memory', $2, $3, 'claude-haiku-5-5', '[]', 'person', 1, 'proposed')`, [W, JSON.stringify(body), await hashOf(body)]);
    expect((await evaluate(W, "fix-cost-centre.a") as any).decision).toBe("validated");
  });

  it("three rejections in a row: dreaming waits for a person", async () => {
    const W = "ap-acme-rej";
    await learningWorker(W);
    for (const i of [1, 2, 3]) await sql(`insert into candidates (id, tenant_id, worker_id, kind, body, hash, author_model, evidence, run_id, safety, state, at)
      values ($1, 'acme', $2, 'memory', '{}', 'x', 'm', '[]', 'r', 0, 'rejected', $3)`, [`bad-${i}`, W, `2026-11-2${i} 00:00:00`]);
    const out: any = await dreamAndEvaluate(W, "dream-b3");
    expect(out.reason).toContain("last 3 candidates were rejected");
  });
});

describe("Step 8: the autonomy report", () => {
  it("counts every attempt, and keeps mandatory approvals apart from corrections", async () => {
    const W = "ap-acme-auto";
    await learningWorker(W);
    const r = await learn(USERS.acmeManager, W, "report?month=2026-11&source=work");
    expect(r).toMatchObject({ attempted: 300, accepted: 285, acceptedWithNoCorrection: 210, acceptanceRate: 0.95, verifiedAutonomyRate: 0.7, criticalErrors: 0 });
    expect(r.mandatoryApprovals).toBeGreaterThan(0);
    expect(r.firstPassAccuracy).not.toBeNull();
    // A failed assignment stays in the count.
    await sql(`insert into experience_records (id, tenant_id, worker_id, assignment_id, month, release, model, invoice, outcome, corrections,
      mandatory_approval, review_minutes, critical, cost_usd, source) values ('x-fail', 'acme', $1, 'x-fail', '2026-11', 'r', 'm', 'INV-X', 'failed', '[]', 0, 10, 0, '0.0049', 'work')`, [W]);
    const after = await learn(USERS.acmeManager, W, "report?month=2026-11&source=work");
    expect(after.attempted).toBe(301);
    expect(after.verifiedAutonomyRate).toBeLessThan(0.7);
  });
});
