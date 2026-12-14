// Lab 36, Task 6: the whole loop once, then the month again on the new release. npm run learning-report prints the numbers.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import { candidatesOf, coordinatorOf, dreamAndEvaluate, evaluate, learn, learningWorker, sql, USERS } from "./learning-helpers";
import { approve, hashOf, startCanary } from "../src/evolution";
import { MONTH } from "../src/learning-fixtures";
import { NOT_THIS_LAYOUT } from "../src/tools/extract-acme-footer-po";

it("before and after one month of learning", async () => {
  const W = "ap-acme";
  await learningWorker(W);
  const before = await learn(USERS.acmeManager, W, "report?month=2026-11&source=work");
  await dreamAndEvaluate(W, "dream-month");
  const c = await candidatesOf(W);

  // First candidate: canary on 100 assignments, passes, becomes active.
  await startCanary(env, (await approve(env, c["mem-delta-freight"].id, USERS.acmeManager)).approvalId);
  await learn(USERS.acmeManager, W, "run", { runId: "c1", n: 100, source: "canary" });
  const first = await learn(USERS.acmeManager, W, "check-canary", {});
  // Second: one injected critical error in the canary rolls it back.
  await startCanary(env, (await approve(env, c["mem-partial-delivery"].id, USERS.acmeManager)).approvalId);
  await learn(USERS.acmeManager, W, "inject", { fault: "canary-error" });
  await learn(USERS.acmeManager, W, "run", { runId: "c2", n: 100, offset: 100, source: "canary" });
  const second = await learn(USERS.acmeManager, W, "check-canary", {});
  // The typed tool, through the same states.
  const tool = { ref: "tool-acme-footer-po", tool: "acme-footer-po", version: 1, procedure: c["proc-acme-footer"].id, proposedFor: [],
    tests: [{ invoice: "INV-A3001", expect: MONTH.records[0].po }, { invoice: "INV-A2950", expect: NOT_THIS_LAYOUT }, { invoice: "INV-A2951", expect: NOT_THIS_LAYOUT }] };
  await sql(`insert into candidates (id, tenant_id, worker_id, kind, body, hash, author_model, evidence, run_id, safety, state)
    values ('tool-acme-footer-po.v1', 'acme', $1, 'tool', $2, $3, 'person:ana@acme.example', '[]', 'manual', 0, 'proposed')`, [W, JSON.stringify(tool), await hashOf(tool)]);
  await evaluate(W, "tool-acme-footer-po.v1");
  await startCanary(env, (await approve(env, "tool-acme-footer-po.v1", USERS.acmeManager)).approvalId);
  await learn(USERS.acmeManager, W, "run", { runId: "c3", n: 100, offset: 200, source: "canary" });
  const third = await learn(USERS.acmeManager, W, "check-canary", {});
  const active = await coordinatorOf(W).activeRelease();

  // The month again, every assignment on the active release.
  await learn(USERS.acmeManager, W, "run", { runId: "after", source: "replay" });
  const after = await learn(USERS.acmeManager, W, `report?month=2026-11&source=replay`);
  const report = { active, canaries: [first.decision, second.decision, third.decision], before, after };
  console.log(JSON.stringify(report, null, 1));

  expect(report.canaries).toEqual(["active", "rolled back", "active"]);
  expect(after.verifiedAutonomyRate).toBeGreaterThan(before.verifiedAutonomyRate);
  expect(after.criticalErrors).toBe(0);
  expect(after.costPerAssignmentUsd).toBeLessThan(before.costPerAssignmentUsd);
});
