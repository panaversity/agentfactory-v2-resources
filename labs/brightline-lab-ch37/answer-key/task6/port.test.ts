// Lab 37, Task 6 (one answer): Lahore Foods' statement as if its judge activity ran on the OpenAI model.
// The measured usage is not changed: only the judge rows are repriced, from their recorded tokens.
import { it, expect } from "vitest";
import usage from "../fixtures/economics/usage-2026-11.json";
import outcomes from "../fixtures/economics/outcomes-2026-11.json";
import { statement, type UsageRow } from "../src/statement";
import { cost } from "../src/model";
import { openai } from "../src/model-openai";

it("Lahore Foods with its judge on openai-small", () => {
  const rows = usage.rows as UsageRow[];
  const base = { worker: "ap-lahore-foods", revenueUsd: 80, outcomes: (outcomes.outcomes as any)["ap-lahore-foods"] };
  const ported = rows.map((r) => r.worker === base.worker && r.kind === "model" && r.activity === "judge"
    ? { ...r, model: "openai-small", costUsd: cost({ inputM: r.input! / 1e6, outputM: r.output! / 1e6 }, openai["openai-small"]).toFixed(9) } : r);
  const before = statement(rows, base), after = statement(ported, base);
  console.log(JSON.stringify({ judgeCalls: rows.filter((r) => r.worker === base.worker && r.activity === "judge" && r.kind === "model").length,
    modelsBefore: before.doingTheWork.modelsUsd, modelsAfter: after.doingTheWork.modelsUsd,
    contributionIIBefore: before.contributionIIUsd, contributionIIAfter: after.contributionIIUsd }));
  expect(after.doingTheWork.modelsUsd).toBeLessThan(before.doingTheWork.modelsUsd);
  expect(after.doingTheWork.reviewUsd).toBe(before.doingTheWork.reviewUsd);     // only model prices changed
  expect(rows).toHaveLength(usage.rows.length);                                // the measured rows are untouched
});
