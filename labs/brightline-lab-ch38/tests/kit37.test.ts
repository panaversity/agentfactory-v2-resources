// The lab ships this test. It fails until Lab 37's statement exists (Task 2).
import { it, expect } from "vitest";
import usage from "../fixtures/economics/usage-2026-11.json";
import outcomes from "../fixtures/economics/outcomes-2026-11.json";
import revenue from "../fixtures/economics/revenue.json";

it("Lab 37's statement exists and reads the recorded month (Task 2)", async () => {
  const path = "../src/statement";
  const m: any = await import(/* @vite-ignore */ path).catch(() => null);
  expect(m?.statement, "src/statement.ts exports statement(rows, { worker, revenueUsd, outcomes })").toBeTypeOf("function");
  expect(m?.reconcile, "src/statement.ts exports reconcile(rows, bill)").toBeTypeOf("function");
  const s = m.statement(usage.rows, { worker: "ap-acme", revenueUsd: (revenue as any).acme, outcomes: (outcomes.outcomes as any)["ap-acme"] });
  expect(s.contributionIIUsd, "the statement returns contributionIUsd, learningUsd and contributionIIUsd in dollars").toBeTypeOf("number");
  expect(Array.isArray(s.findings), "the statement returns its findings as a list of sentences").toBe(true);
});
