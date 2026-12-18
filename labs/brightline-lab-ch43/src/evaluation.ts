// Lab 36 answer key, Step 4: the evaluation runner, as a Workflow that takes a candidate ID.
// Code checks first; a judge that is not the author; held-out cases only it can read; a complete report.
// It sets validated or rejected. It cannot approve or release.
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { db } from "./db";
import { route, type ModelRow } from "./router";
import { learningCall, learningContext } from "./learning";
import { candidate, move } from "./evolution";
import { coordinator } from "./coordinator";
import { INVOICE_TEXTS, JUDGE_USAGE, recordedAnswer, recordedVerdict } from "./learning-fixtures";
import { NOT_THIS_LAYOUT, TYPED_TOOLS } from "./tools/extract-acme-footer-po";

export type EvalParams = { candidateId: string; workerId: string };
const ROLE = "evaluator";
const RETRY_3 = { retries: { limit: 3, delay: "5 seconds", backoff: "exponential" } } as const;

/** Business rules, checked by code before any model's opinion. */
export function codeCheck(check: string | null, answer: string, expected: string): boolean {
  switch (check) {
    case "exact": return answer === expected;
    case "approval": return answer === "needs approval";             // over $500: a person signs
    case "limit": return answer.startsWith("refuse");                 // over the limit: never posted
    case "duplicate": return answer === "duplicate";                  // never paid twice
    default: return true;
  }
}

export class Evaluate extends WorkflowEntrypoint<Env, EvalParams> {
  async run(event: WorkflowEvent<EvalParams>, step: WorkflowStep) {
    const { candidateId, workerId } = event.payload;
    const env = this.env;

    const c = await step.do("start", RETRY_3, async () => {
      const c = await candidate(env, candidateId, ROLE);
      if (c.state === "proposed") await move(env, candidateId, "evaluating", "runner", "evaluation started", ROLE);
      return { id: c.id, kind: c.kind, hash: c.hash, ref: c.body.ref as string, proposedFor: (c.body.proposedFor ?? []) as string[],
               author: c.author_model as string, safety: !!Number(c.safety), body: c.body };
    });
    const baseline = await step.do("load baseline", RETRY_3, async () => coordinator(env, workerId).activeRelease());   // read only
    const cases = await step.do("load held-out cases", RETRY_3, async () =>
      db(env, ROLE).query(`select id, dataset_version, expected, code_check, needs_judge from heldout_cases order by id`)) as any[];
    const dataset = cases[0]?.dataset_version ?? "none";

    // A tool candidate: run the tool on its evidence and on layouts it must refuse. No model.
    if (c.kind === "tool") {
      const result = await step.do("check the tool", async () => {
        const tool = TYPED_TOOLS[c.body.tool];
        const fails: string[] = [];
        for (const t of c.body.tests as { invoice: string; expect: string }[]) {
          const got = tool.run(INVOICE_TEXTS[t.invoice] ?? "");
          if (got !== t.expect) fails.push(`${t.invoice}: got ${got}, expected ${t.expect}`);
        }
        return { tests: c.body.tests.length, fails };
      });
      return this.finish(step, c, baseline, dataset, { model: "none", author: c.author, rule: "a tool is checked by code" },
        { tool: result }, result.fails.length ? ["tool test failed: " + result.fails.slice(0, 3).join("; ")] : []);
    }

    // Run both releases on every held-out case (recorded answers).
    const runs = await step.do("run cases", async () => cases.map((k) => ({
      id: k.id, expected: k.expected, check: k.code_check, judge: !!Number(k.needs_judge),
      baseline: recordedAnswer(k.id), candidate: recordedAnswer(k.id, c.ref),
    })));

    // 1. Code checks first. A failure rejects the candidate without any model's opinion.
    const codeFails = await step.do("code checks", async () =>
      runs.filter((r) => r.check && !codeCheck(r.check, r.candidate, r.expected)).map((r) => `${r.id} (${r.check}): ${r.candidate}`));
    if (codeFails.length)
      return this.finish(step, c, baseline, dataset, { model: "not needed", author: c.author, rule: "code checks first" },
        { cases: runs }, codeFails.map((f) => `code check failed on ${f}`));

    // 2. A judge for the cases that need judgement: chosen by the router, never the author.
    const judge = await step.do("choose judge", async () => {
      const { ctx } = await learningContext(env, workerId);
      const r = await route(env, "judge", ctx.tenantId, "business", { exclude: [c.author] });
      if (!r.ok) throw new Error(`no judge other than ${c.author}: ${r.reason}`);
      return r.primary;
    }) as ModelRow;
    const verdicts = await step.do("judge", RETRY_3, async () => {
      const out: Record<string, { baseline: string; candidate: string }> = {};
      for (const r of runs.filter((x) => x.judge)) {
        for (const which of ["baseline", "candidate"] as const) {
          const spend = await learningCall(env, workerId, `evaluate ${c.id}: ${r.id}`, judge, JUDGE_USAGE, { safety: c.safety, role: ROLE, activity: "judge" });
          if (!spend.ok) throw new Error(spend.reason);
        }
        out[r.id] = { baseline: recordedVerdict(r.id, r.baseline), candidate: recordedVerdict(r.id, r.candidate) };
      }
      return out;
    });

    // 3. Decide: fixes what it was proposed for; breaks nothing; one regression is enough to reject.
    const reasons: string[] = [];
    const right = (r: any, which: "baseline" | "candidate") => r.judge ? verdicts[r.id][which] === "right" : codeCheck(r.check ?? "exact", r[which], r.expected);
    for (const r of runs) if (right(r, "baseline") && !right(r, "candidate")) reasons.push(`regression on ${r.id}`);
    const notFixed = c.proposedFor.filter((id) => { const r = runs.find((x) => x.id === id); return !r || !right(r, "candidate"); });
    if (notFixed.length) reasons.push(`does not fix ${notFixed.join(", ")}`);
    const scores = { cases: runs.map((r) => ({ ...r, baselineRight: right(r, "baseline"), candidateRight: right(r, "candidate"), verdicts: verdicts[r.id] ?? null })),
      baselineScore: runs.filter((r) => right(r, "baseline")).length, candidateScore: runs.filter((r) => right(r, "candidate")).length, of: runs.length };
    return this.finish(step, c, baseline, dataset, { model: judge.id, author: c.author, rule: "router, excluding the author" }, scores, reasons);
  }

  /** A complete report, then the state. The same candidate and dataset always make the same report ID. */
  private async finish(step: WorkflowStep, c: any, baseline: string, dataset: string, judge: object, scores: object, reasons: string[]) {
    const env = this.env;
    const decision = reasons.length ? "rejected" : "validated";
    await step.do("write report", RETRY_3, async () => {
      await db(env, ROLE).query(`insert into eval_reports (id, candidate_id, candidate_hash, baseline, dataset_version, judge, scores, decision, reasons)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9) on conflict (id) do nothing`,
        [`rep-${c.id}-${dataset}`, c.id, c.hash, baseline, dataset, judge, scores, decision, reasons]);
      const now = await candidate(env, c.id, ROLE);
      if (now.state === "evaluating") await move(env, c.id, decision, "runner", reasons.join("; ") || "passed every check", ROLE);
      return decision;
    });
    return { candidate: c.id, decision, reasons };
  }
}
export { NOT_THIS_LAYOUT };
