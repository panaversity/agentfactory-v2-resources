// Lab 34 answer key, Steps 2 and 5: the month-end reconciliation as a Workflow.
// Each business step is its own step.do with its own retry rule (spec-reconcile.md).
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { db } from "./db";
import { CONTRACT } from "./contract";
import { coordinator } from "./coordinator";
import { consumeEvent, type ReconcileParams } from "./process";
import { authorize } from "./contract";
import { checkReview, fetchInvoices, fetchOrders, matchByRule, normalize, publish, requestReview, suggestMatches, writeReport } from "./recon";

const RETRY_5 = { retries: { limit: 5, delay: "10 seconds", backoff: "exponential" } } as const;
const RETRY_3 = { retries: { limit: 3, delay: "5 seconds", backoff: "exponential" } } as const;
const RETRY_2 = { retries: { limit: 2, delay: "5 seconds", backoff: "constant" } } as const;

export class Reconcile extends WorkflowEntrypoint<Env, ReconcileParams> {
  async run(event: WorkflowEvent<ReconcileParams>, step: WorkflowStep) {
    const p = event.payload;
    const { client, month, processId } = p;
    const env = this.env;
    const ran = (name: string) => db(env).query(`insert into step_runs (key, n) values ($1, 1)
      on conflict (key) do update set n = step_runs.n + 1 returning n`, [`${processId}:${name}`]);
    const record = (kind: string, body: object = {}) => consumeEvent(env, { eventId: `${processId}:${kind}`, processId, kind, body });

    const invoices = await step.do("fetch invoices", RETRY_5, async () => { await ran("fetch invoices"); return fetchInvoices(client, month); });
    const orders = await step.do("fetch purchase orders", RETRY_5, async () => { await ran("fetch purchase orders"); return fetchOrders(client, month); });
    await step.do("clean records", RETRY_3, async () => { await ran("clean records"); return { invoices: invoices.count, orders: orders.count }; });
    const matched = await step.do("match by rule", RETRY_3, async () => {
      const [{ n }] = await ran("match by rule");
      if (p.faults?.matchInterruptOnce && Number(n) === 1) throw new Error("interrupted during step 4 (test fault)");
      return matchByRule(normalize(client, month));
    });
    const suggested = await step.do("model on unclear cases", RETRY_2, async () => {
      await ran("model on unclear cases");
      return suggestMatches(env, matched.unclear, p.budgetUsd ?? CONTRACT.modelBudgetUsd, p.workerId);
    });
    const report = await step.do("write report", RETRY_3, async () => { await ran("write report"); return writeReport(processId, matched, suggested); });
    const review = await step.do("ask for review", RETRY_3, async () => {
      await ran("ask for review");
      const r = await requestReview(env, processId, client, report.hash);
      await record("review_requested", { reportHash: report.hash, reviewer: r.reviewer, link: r.link, correlationId: p.correlationId });
      return r;
    });

    let answer: { token: string; approved: boolean; reason?: string };
    try {
      const e = await step.waitForEvent<{ token: string; approved: boolean; reason?: string }>("wait for review",
        { type: "report-review", timeout: `${CONTRACT.reviewWaitDays} days` });
      answer = e.payload;
    } catch {
      // No review in time: escalate, publish nothing.
      await step.do("escalate", RETRY_3, async () => { await ran("escalate"); await record("escalated", { to: CONTRACT.escalateTo }); return true; });
      await this.tell(step, p, "escalated", `no review in ${CONTRACT.reviewWaitDays} days; escalated to ${CONTRACT.escalateTo}. Nothing was published.`);
      return { status: "escalated" };
    }

    const ok = await step.do("check the review", RETRY_3, () => checkReview(env, answer, { processId, client, reportHash: report.hash, workerId: p.workerId }));
    if (!ok.approved) {
      const kind = ok.reason === "the worker was revoked" ? "stopped" : "rejected";
      await step.do(`record ${kind}`, RETRY_3, async () => { await record(kind, { reason: ok.reason }); return true; });
      await this.tell(step, p, kind, `${ok.reason}. Nothing was published.`);
      return { status: kind, reason: ok.reason };
    }

    // Step 9: check the flag again at the step that acts, then publish with a key.
    const pub = await step.do("publish report", RETRY_5, async () => {
      await ran("publish report");
      if (await coordinator(env, p.workerId).isRevoked()) return { published: false, stopped: true };
      if (p.workerId) {   // Lab 35: the contract again, inside the step that acts
        const ok = await authorize(env, { kind: "step", name: "publish report", tenantId: client },
          { tenantId: p.tenantId!, workerId: p.workerId, workerVersion: p.workerVersion ?? 1, correlationId: p.correlationId });
        if (ok.result !== "allow") return { published: false, stopped: true };
      }
      const r = await publish(env, processId, report.hash);
      const [{ n }] = await db(env).query(`select n from step_runs where key = $1`, [`${processId}:publish report`]);
      if (Number(n) <= (p.faults?.publishFailAfterWrite ?? 0)) throw new Error("lost the reply after publishing (test fault)");
      await record("published", { reportHash: report.hash, approvedBy: ok.by, costUsd: String(suggested.costUsd) });
      return r;
    });
    if ((pub as any).stopped) {
      await step.do("record stopped", RETRY_3, async () => { await record("stopped", { reason: "revoked before publishing" }); return true; });
      await this.tell(step, p, "stopped", "the worker was revoked before publishing. Nothing was published.");
      return { status: "stopped" };
    }
    await this.tell(step, p, "published", `approved by ${ok.by} and published: ${report.matched} matched, ${report.exceptions.length} exceptions, ${report.needsPerson.length} need a person.`);
    return { status: "published", reportHash: report.hash, review: review.link ? "sent" : "" };
  }

  /** Step 10: tell the conversation that started it, as a message with an operation ID. */
  private async tell(step: WorkflowStep, p: ReconcileParams, outcome: string, text: string) {
    await step.do("tell the worker", RETRY_5, async () => {
      if (!p.conversation) return { told: false };
      const r = await this.env.AP_WORKER.getByName(p.conversation)
        .submit(`Reconciliation ${p.processId}: ${outcome}. ${text}`, `${p.processId}:result`);
      return { told: true, accepted: (r as any)?.accepted ?? null };
    });
  }
}
