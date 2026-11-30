// Lab 37 answer key, Step 1: the four failure tests from spec-report.md, and the checks around them.
import { describe, it, expect } from "vitest";
import usage from "../fixtures/economics/usage-2026-11.json";
import outcomes from "../fixtures/economics/outcomes-2026-11.json";
import bill from "../fixtures/economics/bill-2026-11.json";
import { forCorrelation, reconcile, statement, toNano, type UsageRow } from "../src/statement";

const rows = usage.rows as UsageRow[];
const acme = { worker: "ap-acme", revenueUsd: 100, outcomes: (outcomes.outcomes as any)["ap-acme"] };
const lahore = { worker: "ap-lahore-foods", revenueUsd: 80, outcomes: (outcomes.outcomes as any)["ap-lahore-foods"] };
const row = (x: Partial<UsageRow>): UsageRow => ({ id: "t", callId: "t", tenant: "acme", worker: "w", kind: "model", activity: "extract", costUsd: "0", ...x });

describe("spec-report.md failure tests", () => {
  it("1. a model call recorded twice (a retry) is counted once", () => {
    const one = statement([row({ id: "a", callId: "c1", costUsd: "0.0004" })], { worker: "w", revenueUsd: 1, outcomes: [] as any });
    const two = statement([row({ id: "a", callId: "c1", costUsd: "0.0004" }), row({ id: "b", callId: "c1", costUsd: "0.0004" })], { worker: "w", revenueUsd: 1, outcomes: [] as any });
    expect(two.doingTheWork.modelsUsd).toBe(one.doingTheWork.modelsUsd);
    expect(two.findings[0]).toContain("duplicate");
  });
  it("2. a dreaming run appears under learning, never under doing the work", () => {
    const s = statement([row({ kind: "model", activity: "reflect", workflow: "dreaming", costUsd: "0.0051" })], { worker: "w", revenueUsd: 1, outcomes: [] as any });
    expect(s.learningUsd).toBe(0.0051);
    expect(s.doingTheWork.modelsUsd).toBe(0);
    expect(s.findings.join(" ")).toContain("misfiled");
  });
  it("3. summing 1,000,000 calls of $0.0000005 gives exactly $0.50", () => {
    let floats = 0, nano = 0;
    for (let i = 0; i < 1_000_000; i++) { floats += 0.0000005; nano += toNano("0.0000005"); }
    expect(floats).not.toBe(0.5);                 // why money is never a float
    expect(nano).toBe(500_000_000);               // exactly $0.50 in nano-dollars
  });
  it("4. a model total more than 2% off the provider bill gives a warning, not a silent total", () => {
    expect(reconcile(rows, { Anthropic: "3.40" }).warnings[0]).toMatch(/^warning: Anthropic/);
    expect(reconcile(rows, bill.providers).warnings).toEqual([]);           // the real bill agrees within 2%
  });
});

describe("the statement on the recorded month", () => {
  it("finds the two duplicate rows and the misfiled dreaming run, and says so", () => {
    const a = statement(rows, acme), l = statement(rows, lahore);
    const all = [...a.findings, ...l.findings];
    expect(all.filter((f) => f.startsWith("duplicate"))).toHaveLength(2);
    expect(all.filter((f) => f.startsWith("misfiled"))).toHaveLength(1);
  });
  it("a row with no kind stops the report", () => {
    expect(() => statement([row({ kind: undefined })], { worker: "w", revenueUsd: 1, outcomes: [] as any })).toThrow(/no kind/);
  });
  it("the lines add up: Contribution I and II, from integer nano-dollars", () => {
    const s = statement(rows, acme);
    expect(s.nano.c1).toBe(s.nano.revenue - s.nano.doing);
    expect(s.nano.c2).toBe(s.nano.c1 - s.nano.learning);
    expect(s.contributionIIUsd).toBeLessThan(s.contributionIUsd);
  });
  it("one assignment's rows add up to its cost", () => {
    const one = forCorrelation(rows, "corr-ac002");          // an unclear invoice: conversation, extract, judge, runtime
    expect(one.rows.map((r) => r.activity)).toEqual(["conversation", "conversation", "conversation", "conversation", "extract", "judge", "durable-object"]);
    expect(one.totalUsd).toBe(0.008132);                     // 0.004880 + 0.0004 + 0.0017 + 0.001152
  });
});
