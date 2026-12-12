// Lab 37 answer key, Step 1: the monthly contribution statement, per worker.
// Money is added as integer nano-dollars (billionths), never as floating-point dollars.

export type UsageRow = {
  id: string; callId: string; tenant: string; worker: string; kind?: string; activity: string;
  assignment?: string; correlation?: string; model?: string; input?: number; output?: number;
  workflow?: string; minutes?: number; costUsd: string;
};
export type Outcome = { assignment: string; outcome: "accepted" | "rejected" | "failed"; corrected: boolean };

const NANO = 1_000_000_000;
/** "0.0000005" -> 500. Exact: the decimal string is read digit by digit, never through a float. */
export function toNano(usd: string): number {
  const m = /^(-?)(\d+)(?:\.(\d{0,9}))?$/.exec(usd.trim());
  if (!m) throw new Error(`not an amount: ${usd}`);
  const n = Number(m[2]) * NANO + Number((m[3] ?? "").padEnd(9, "0"));
  return m[1] ? -n : n;
}
export const usd = (nano: number) => Number((nano / NANO).toFixed(4));   // only for display

const PROVIDER: Record<string, string> = { "claude-haiku-5-5": "Anthropic", "claude-sonnet-5-5": "Anthropic", "qwen3.7-flash": "Alibaba Cloud", "deepseek-flash": "DeepSeek" };
const KINDS = ["model", "runtime", "process", "review", "other", "learning"];

/** Where a row belongs. Dreaming, evaluation and approving an improvement are learning, whatever kind they were given. */
export function lineOf(r: UsageRow): "models" | "runtime" | "processes" | "review" | "other" | "learning" {
  if (r.kind === "learning" || r.workflow === "dreaming" || r.workflow === "evaluate" || r.activity === "reflect") return "learning";
  return ({ model: "models", runtime: "runtime", process: "processes", review: "review", other: "other" } as const)[r.kind as "model"];
}

export function statement(rows: UsageRow[], o: { worker: string; revenueUsd: number; outcomes: Outcome[] }) {
  const mine = rows.filter((r) => r.worker === o.worker);
  const findings: string[] = [];
  for (const r of mine) {
    if (!r.kind) throw new Error(`usage row ${r.id} has no kind: the report stops`);
    if (!KINDS.includes(r.kind)) throw new Error(`usage row ${r.id} has an unknown kind: ${r.kind}`);
  }
  // 1. Each cost once: a retried call recorded twice has the same callId.
  const seen = new Map<string, UsageRow>();
  for (const r of mine) {
    if (seen.has(r.callId)) { findings.push(`duplicate: ${r.id} repeats call ${r.callId} (${seen.get(r.callId)!.id}); counted once`); continue; }
    seen.set(r.callId, r);
  }
  const once = [...seen.values()];
  // 2. Each cost in its right line.
  const lines = { models: 0, runtime: 0, processes: 0, review: 0, other: 0, learning: 0 };
  const misfiled = new Set<string>();
  for (const r of once) {
    const line = lineOf(r);
    if (line === "learning" && r.kind !== "learning") misfiled.add(`${r.workflow ?? r.activity} recorded as "${r.kind}"`);
    lines[line] += toNano(r.costUsd);
  }
  for (const m of misfiled) findings.push(`misfiled: a ${m}; counted under learning`);
  const revenue = Math.round(o.revenueUsd * NANO);
  const doing = lines.models + lines.runtime + lines.processes + lines.review + lines.other;
  const c1 = revenue - doing, c2 = c1 - lines.learning;
  // 3. Quality: from the assignments' outcomes. Every attempt counts.
  const attempted = o.outcomes.length;
  const accepted = o.outcomes.filter((x) => x.outcome === "accepted").length;
  const clean = o.outcomes.filter((x) => x.outcome === "accepted" && !x.corrected).length;
  return {
    worker: o.worker,
    revenueUsd: usd(revenue),
    doingTheWork: { modelsUsd: usd(lines.models), runtimeUsd: usd(lines.runtime), processesUsd: usd(lines.processes), reviewUsd: usd(lines.review), otherUsd: usd(lines.other), totalUsd: usd(doing) },
    contributionIUsd: usd(c1),
    learningUsd: usd(lines.learning),
    contributionIIUsd: usd(c2),
    marginPct: Number((c2 / revenue * 100).toFixed(1)),
    attempted, accepted, verifiedAutonomyRate: Number((clean / attempted).toFixed(4)),
    costPerAcceptedUsd: Number(((doing + lines.learning) / accepted / NANO).toFixed(5)),
    reviewMinutes: once.filter((r) => r.kind === "review").reduce((s, r) => s + (r.minutes ?? 0), 0),
    findings,
    nano: { revenue, ...lines, doing, c1, c2 },
  };
}

/** One assignment, by its correlation ID: its rows and their sum, to check by hand. */
export function forCorrelation(rows: UsageRow[], correlation: string) {
  const mine = [...new Map(rows.filter((r) => r.correlation === correlation).map((r) => [r.callId, r])).values()];
  return { rows: mine.map((r) => ({ id: r.id, kind: r.kind, activity: r.activity, model: r.model, costUsd: r.costUsd })),
    totalUsd: mine.reduce((s, r) => s + toNano(r.costUsd), 0) / NANO };
}

/** Billed, not list: the month's model rows (every worker, each call once) against the providers' invoices.
 *  More than 2% apart is a warning, never a silent total. */
export function reconcile(rows: UsageRow[], bill: Record<string, string>) {
  const once = [...new Map(rows.map((r) => [r.callId, r])).values()];
  const list: Record<string, number> = {};
  for (const r of once) if (r.model) list[PROVIDER[r.model]] = (list[PROVIDER[r.model]] ?? 0) + toNano(r.costUsd);
  const warnings: string[] = [];
  const lines = Object.entries(bill).map(([provider, billed]) => {
    const l = list[provider] ?? 0, b = toNano(billed);
    const diff = l ? (b - l) / l : 1;
    if (Math.abs(diff) > 0.02) warnings.push(`warning: ${provider} billed $${usd(b)} against $${usd(l)} at list prices (${(diff * 100).toFixed(1)}%): find out why before you trust the total`);
    return { provider, listUsd: usd(l), billedUsd: usd(b), differencePct: Number((diff * 100).toFixed(2)) };
  });
  return { lines, warnings };
}
