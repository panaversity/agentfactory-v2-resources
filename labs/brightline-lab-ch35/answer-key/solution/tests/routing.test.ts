// Lab 35, Task 5: measure each route. npm run routing prints the numbers for docs/routing-report.md.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import golden from "../fixtures/platform/golden20.json";
import recorded from "../fixtures/platform/answers.json";
import month from "../fixtures/platform/month-300.json";
import { callCost, route, type Activity, type ModelRow } from "../src/router";
import { sql } from "./platform-helpers";

const ACTS: Activity[] = ["extract", "judge", "exception"];
const usage = (recorded as any).usage as Record<Activity, { input: number; output: number }>;

it("routes, right answers and monthly cost per tenant", async () => {
  const [haiku] = await sql(`select * from model_registry where id = 'claude-haiku-5-5'`);
  const report: any = {};
  for (const tenant of ["acme", "lahore-foods"]) {
    const t: any = { activities: {}, month: {} };
    const chosen: Record<string, ModelRow> = {};
    for (const a of ACTS) {
      const r: any = await route(env, a, tenant, "business");
      chosen[a] = r.primary;
      const qs = (golden as any[]).filter((g) => g.activity === a);
      const right = qs.filter((g) => (recorded as any).answers[r.primary.id][g.id] === g.expected).length;
      t.activities[a] = { model: r.primary.id, right: `${right}/${qs.length}`, costPerCallUsd: +callCost(r.primary, usage[a]).toFixed(6) };
    }
    t.activities["match by rule"] = { model: "no model", right: "rule", costPerCallUsd: 0 };
    let routed = 0, allHaiku = 0, routedExc = 0, haikuExc = 0;
    for (const inv of (month as any).invoices) {
      routed += callCost(chosen.extract, usage.extract);
      if (inv.kind === "unclear") routed += callCost(chosen.judge, usage.judge);
      if (inv.kind === "exception") { routed += callCost(chosen.exception, usage.exception); routedExc += callCost(chosen.exception, usage.exception); }
      // All Haiku, no rule: every invoice is extracted and judged by Haiku, exceptions too.
      allHaiku += callCost(haiku, usage.extract) + callCost(haiku, usage.judge);
      if (inv.kind === "exception") { allHaiku += callCost(haiku, usage.exception); haikuExc += callCost(haiku, usage.exception); }
    }
    t.month = { invoices: 300, routedUsd: +routed.toFixed(2), allHaikuUsd: +allHaiku.toFixed(2),
      // Like for like: the same work without the exceptions, which all-Haiku handles below the minimum.
      routedWithoutExceptionsUsd: +(routed - routedExc).toFixed(2), allHaikuWithoutExceptionsUsd: +(allHaiku - haikuExc).toFixed(2) };
    report[tenant] = t;
  }
  console.log(JSON.stringify(report, null, 1));
  expect(report.acme.month.routedWithoutExceptionsUsd).toBeLessThan(report.acme.month.allHaikuWithoutExceptionsUsd);
  expect(report.acme.month.routedUsd).toBeGreaterThan(report["lahore-foods"].month.routedUsd); // the data rule costs Acme
  expect(report.acme.activities.extract.model).toBe("claude-haiku-5-5");
  expect(report["lahore-foods"].activities.extract.model).toBe("qwen3.7-flash");
});
