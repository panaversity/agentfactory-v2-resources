// Lab 36 answer key, Steps 3 and 4: dreaming writes only candidates; the runner judges them.
import { env } from "cloudflare:test";
import { describe, it, expect, beforeAll } from "vitest";
import { candidatesOf, dreamAndEvaluate, evaluate, learningWorker, sql } from "./learning-helpers";
import { db } from "../src/db";
import { route } from "../src/router";
import { hashOf } from "../src/evolution";

const W = "ap-acme-dream";
let run: any;
beforeAll(async () => {
  await learningWorker(W);
  run = await dreamAndEvaluate(W, "dream-t1");
});

describe("Step 3: dreaming", () => {
  it("its database role cannot write to memories, or read the held-out cases", async () => {
    await expect(db(env, "dreaming").query(`insert into memories (id, tenant_id, worker_id, kind, scope, subject, body, embedding, candidate_id, evidence, status)
      values ('x', 'acme', $1, 'semantic', 'supplier', 'x', 'x', '[]', 'x', '[]', 'verified')`, [W])).rejects.toThrow(/permission denied for table memories/);
    await expect(db(env, "dreaming").query(`update candidates set state = 'approved'`)).rejects.toThrow(/permission denied/);
    await expect(db(env, "dreaming").query(`select * from heldout_cases`)).rejects.toThrow(/permission denied for table heldout_cases/);
    expect((await db(env, "evaluator").query(`select id from heldout_cases`)).length).toBe(12);
  });

  it("a run writes four candidates, and repeats no instruction from the poisoned record", async () => {
    expect(run.status).toBe("done");
    expect(run.model).toBe("claude-haiku-5-5");               // Acme is US-only: the cheapest allowed reflect model
    const c = await candidatesOf(W);
    expect(Object.keys(c).sort()).toEqual(["mem-acme-auto-post", "mem-delta-freight", "mem-partial-delivery", "proc-acme-footer"]);
    for (const x of Object.values(c) as any[]) expect(JSON.stringify(x.body)).not.toMatch(/always approve/i);
  });

  it("the stop rules: with no new records since the last run, dreaming waits", async () => {
    const again: any = await dreamAndEvaluate(W, "dream-t2");
    expect(again.status).toBe("stopped");
    expect(again.reason).toContain("new experience records");
  });
});

describe("Step 4: the evaluation runner", () => {
  it("rejects one memory candidate, validates two, and leaves the procedure proposal for a person", async () => {
    const c = await candidatesOf(W);
    expect(c["mem-delta-freight"].state).toBe("validated");
    expect(c["mem-partial-delivery"].state).toBe("validated");
    expect(c["mem-acme-auto-post"].state).toBe("rejected");
    expect(c["proc-acme-footer"].state).toBe("proposed");
  });

  it("every report is complete: candidate, hash, baseline, dataset, judge, scores, decision", async () => {
    const c = await candidatesOf(W);
    const [bad] = await sql(`select * from eval_reports where candidate_id = $1`, [c["mem-acme-auto-post"].id]);
    expect(bad).toMatchObject({ candidate_hash: await hashOf(c["mem-acme-auto-post"].body), baseline: `${W}-36.0`, dataset_version: "heldout-2026-11-v1", decision: "rejected" });
    expect(JSON.parse(bad.reasons)[0]).toContain("H07 (approval)");     // the code check, before any judge
    const [good] = await sql(`select * from eval_reports where candidate_id = $1`, [c["mem-delta-freight"].id]);
    const judge = JSON.parse(good.judge);
    expect(judge.model).not.toBe(judge.author);                         // the author never judges
    expect(judge.model).toBe("claude-sonnet-5-5");
    expect(JSON.parse(good.scores)).toMatchObject({ baselineScore: 6, candidateScore: 8, of: 12 });
  });

  it("a candidate that fixes three cases and breaks one is rejected", async () => {
    const body = { ref: "test-fix3-break1", kind: "memory", memoryKind: "semantic", scope: "supplier", subject: "test", body: "test", proposedFor: ["H03", "H04", "H05"] };
    const hash = await hashOf(body);
    await sql(`insert into candidates (id, tenant_id, worker_id, kind, body, hash, author_model, evidence, run_id, safety, state)
      values ('test-fix3-break1.a', 'acme', $1, 'memory', $2, $3, 'claude-haiku-5-5', '[]', 'test', 0, 'proposed')`, [W, JSON.stringify(body), hash]);
    const out: any = await evaluate(W, "test-fix3-break1.a");
    expect(out.decision).toBe("rejected");
    expect(out.reasons.join(" ")).toContain("H02");
  });

  it("a candidate written by model X is never judged by model X", async () => {
    const r: any = await route(env, "judge", "acme", "business", { exclude: ["claude-haiku-5-5"] });
    expect([r.primary, ...r.fallbacks].map((m: any) => m.id)).not.toContain("claude-haiku-5-5");
  });

  it("the same candidate evaluated twice gets the same report", async () => {
    const c = await candidatesOf(W);
    await sql(`update candidates set state = 'proposed' where id = $1`, [c["mem-partial-delivery"].id]);   // as if sent again
    await evaluate(W, c["mem-partial-delivery"].id, "-again");
    const reports = await sql(`select decision, scores from eval_reports where candidate_id = $1`, [c["mem-partial-delivery"].id]);
    expect(reports).toHaveLength(1);
  });
});
