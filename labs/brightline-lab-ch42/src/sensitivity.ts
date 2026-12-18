// Lab 37 answer key, Step 1: change one assumption at a time on a worker's MEASURED statement.
// model.ts supplies the prices and formulas; the measured rows supply the volumes.
import { cost, humanCost, models, profiles, qwenTiers, requiredPrice, type Price } from "./model";
import { statement, toNano, type UsageRow } from "./statement";

/** Claude Haiku's price for prompts over 100K tokens (the book's price table, 29 November 2026). */
const haikuLong: Price = { input: 0.50, output: 2.50 };
const PRICE: Record<string, Price> = { "claude-haiku-5-5": models.haiku.peak, "claude-sonnet-5-5": models.sonnet.peak, "qwen3.7-flash": qwenTiers.short };
const NEXT_TIER: Record<string, Price> = { "claude-haiku-5-5": haikuLong, "claude-sonnet-5-5": models.sonnet.peak, "qwen3.7-flash": qwenTiers.medium };

const reprice = (rows: UsageRow[], price: (r: UsageRow) => Price | null) => rows.map((r) => {
  if (!r.model || r.kind !== "model" || r.activity === "reflect") return r;            // work rows only
  const p = price(r);
  if (!p) return r;
  return { ...r, costUsd: cost({ inputM: (r.input ?? 0) / 1e6, outputM: (r.output ?? 0) / 1e6 }, p).toFixed(9) };
});

export function sensitivity(rows: UsageRow[], base: Parameters<typeof statement>[1]) {
  const measured = statement(rows, base);
  const c2 = (rs: UsageRow[]) => statement(rs, base).contributionIIUsd;
  const assignments = measured.attempted;
  // Review at a given rate: model.ts's formula (3 minutes, $12 an hour), replacing the measured review rows.
  const atReview = (rate: number) => {
    const h = humanCost({ ...profiles.medium, assignments }, { discretionaryReviewRate: rate });
    const kept = rows.filter((r) => !(r.worker === base.worker && r.kind === "review"));
    return c2([...kept, { id: "review-case", callId: "review-case", tenant: "", worker: base.worker, kind: "review", activity: "review", minutes: 0, costUsd: h.total.toFixed(6) }]);
  };
  const cases = [
    { case: "measured", contributionIIUsd: measured.contributionIIUsd },
    { case: "review at 5%", contributionIIUsd: atReview(0.05) },
    { case: "review at 10%", contributionIIUsd: atReview(0.10) },
    { case: "review at 20%", contributionIIUsd: atReview(0.20) },
    { case: "all work on Claude Haiku", contributionIIUsd: c2(reprice(rows, () => models.haiku.peak)) },
    { case: "context in the next price tier", contributionIIUsd: c2(reprice(rows, (r) => NEXT_TIER[r.model!] ?? null)) },
  ].map((c) => ({ ...c, changeUsd: Number((c.contributionIIUsd - measured.contributionIIUsd).toFixed(2)) }));
  return { worker: base.worker, cases };
}

export { toNano, PRICE };
