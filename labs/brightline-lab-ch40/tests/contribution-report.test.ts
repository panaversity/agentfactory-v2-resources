// Lab 37, Tasks 2 and 4: npm run report prints the statement, the sensitivity cases and the price floor per worker.
import { it, expect } from "vitest";
import usage from "../fixtures/economics/usage-2026-11.json";
import outcomes from "../fixtures/economics/outcomes-2026-11.json";
import bill from "../fixtures/economics/bill-2026-11.json";
import revenue from "../fixtures/economics/revenue.json";
import { reconcile, statement, type UsageRow } from "../src/statement";
import { sensitivity } from "../src/sensitivity";
import { priceFloor } from "../src/price";

it("the contribution report for both workers", () => {
  const rows = usage.rows as UsageRow[];
  const out: any = { reconciliation: reconcile(rows, bill.providers) };
  for (const [worker, tenant] of [["ap-acme", "acme"], ["ap-lahore-foods", "lahore-foods"]]) {
    const base = { worker, revenueUsd: (revenue as any)[tenant], outcomes: (outcomes.outcomes as any)[worker] };
    const s = statement(rows, base);
    const { nano, ...shown } = s;
    out[worker] = { statement: shown, sensitivity: sensitivity(rows, base).cases, priceFloor: priceFloor(s) };
  }
  console.log(JSON.stringify(out, null, 1));
  for (const w of ["ap-acme", "ap-lahore-foods"]) {
    const cases = out[w].sensitivity;
    const review20 = Math.abs(cases.find((c: any) => c.case === "review at 20%").changeUsd);
    for (const other of ["all work on Claude Haiku", "context in the next price tier"])
      expect(review20).toBeGreaterThan(Math.abs(cases.find((c: any) => c.case === other).changeUsd));   // people's time moves it most
  }
  expect(out["ap-acme"].statement.doingTheWork.modelsUsd).toBeGreaterThan(out["ap-lahore-foods"].statement.doingTheWork.modelsUsd);
});
