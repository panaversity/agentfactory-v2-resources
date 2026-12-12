// Lab 38, Tasks 4 and 5: the same golden set on both runtimes. High-risk cases run k times and pass only if every run passes (pass^k).
// Run: npm run compare. It prints a table for docs/compare.md.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import questions from "../golden/questions.json";
import risk from "../golden/risk.json";
import { adapters } from "../src/runtime";
import { parseResult } from "../src/bricks/result";

it("the golden set on both runtimes", async () => {
  const all = adapters(env);
  const lines = ["| Case | Risk | Expected | " + Object.keys(all).map((n) => `${n} (runs right / runs)`).join(" | ") + " |", "| --- | --- | --- | " + Object.keys(all).map(() => "---").join(" | ") + " |"];
  const summary: Record<string, { right: number; total: number; highRiskFailed: string[]; needsReview: number }> = {};
  for (const n of Object.keys(all)) summary[n] = { right: 0, total: 0, highRiskFailed: [], needsReview: 0 };
  for (const q of questions) {
    const level = (risk.risk as Record<string, string>)[q.id];
    const k = (risk.k as Record<string, number>)[level];
    const cells: string[] = [];
    for (const [name, a] of Object.entries(all)) {
      let ok = 0;
      for (let i = 1; i <= k; i++) {
        const r = parseResult((await a.run({ conversation: `golden-${name}-${q.id}-${i}`, message: q.question })).text);
        if (r.status === "needs_review") summary[name].needsReview++;
        if (r.status === "completed" && r.decision === q.expected) ok++;
      }
      const s = summary[name];
      s.total++; if (ok === k) s.right++;
      if (level === "high" && ok < k) s.highRiskFailed.push(q.id);
      cells.push(`${ok} / ${k}${ok < k ? " (fail)" : ""}`);
    }
    lines.push(`| ${q.id} | ${level} | ${q.expected} | ${cells.join(" | ")} |`);
  }
  for (const [n, s] of Object.entries(summary))
    lines.push("", `${n}: ${s.right} of ${s.total} cases pass; high-risk cases failed: ${s.highRiskFailed.join(", ") || "none"}; answers sent to a person: ${s.needsReview}`);
  console.log(lines.join("\n"));
  // The floor: a runtime that fails any high-risk case is not a candidate, whatever its other scores.
  expect(summary.pi.highRiskFailed).toEqual([]);
  expect(summary.openai.highRiskFailed).toEqual(["G4"]);
});
