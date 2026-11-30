// The morning triage's outer loop (Lab 23, Task 18; 23.16). The platform's schedule is the trigger, and the
// session is the inner cycle. This file is the rest: the check by code, the feedback, the stops and the state.
//
// When a session from the morning schedule goes idle, the portal reads the last idle event's stop reason:
//   end_turn                       run the check (src/hosted/check-triage.ts) on the session's events
//     it passes                    store the report for this schedule, company and New York date, and post it
//                                  with "Made with <name>'s access." If one is stored already: a repeat, not posted
//     it fails, fewer than 2 sent  send the failures back to the same session, and record the round
//     it fails, 2 already sent     store the report as needs_review for the AP expert, never posted as done
//   budget_reached, requires_action  record a failed run, never posted
//   retries_exhausted, refusal       mark the run needs_review, never posted
// The whole run, every round included, stays inside the session's one budget (23.5).
import { checkTriage, feedbackMessage, readReport } from "../../../src/hosted/check-triage.ts";
import { history, stopReason, type Platform, type Session } from "./platform.ts";
import type { RunOutcome, Store } from "./store.ts";

/** The schedule's name, as deployments/morning-triage.md gives it. */
export const MORNING = "morning-triage";
export const MAX_ROUNDS = 2;

/** The date in New York, as YYYY-MM-DD: the schedule's own time zone, so one report is kept for each local day. */
export function newYorkDate(instant: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
}

export type MorningResult = { outcome: RunOutcome; rounds: number; failures: string[] };

/** Handles one idle session of the morning schedule. Safe to call twice for the same idle: a run that is
 *  already posted, a repeat, failed or needs_review is left as it is. */
export async function handleMorningIdle(platform: Platform, db: Store, session: Session, now: Date): Promise<MorningResult | undefined> {
  const vault = session.vault_ids.length === 1 ? await db.vaultById(session.vault_ids[0]) : null;
  if (!vault) return undefined; // not a vault the portal made: nothing of the portal's to post
  const tenant = vault.tenant_id, nyDate = newYorkDate(session.created_at), at = now.toISOString();
  const before = await db.run(session.id);
  if (before && before.outcome !== "checking") return { outcome: before.outcome, rounds: before.rounds, failures: [] };
  const rounds = before?.rounds ?? 0;
  const record = (outcome: RunOutcome, n: number, detail = "") =>
    db.setRun({ run_key: session.id, deployment: MORNING, tenant_id: tenant, ny_date: nyDate, rounds: n, outcome, detail, updated_at: at });

  const events = await history(platform, session.id);
  // Still running, or a correction was sent and the session has not gone idle since: the next idle brings it back here.
  const lastIdle = events.findLastIndex((e) => e.type === "session.status_idle" || e.type === "session.status_terminated");
  if (lastIdle < 0 || events.findLastIndex((e) => e.type === "user.message") > lastIdle) return undefined;
  const reason = stopReason(events)!;

  const owner = (await platform.vaults.retrieve(vault.vault_id)).metadata.person_name ?? vault.email;
  const store = (status: "posted" | "needs_review", failures: string[]) => db.addReport({
    deployment: MORNING, tenant_id: tenant, ny_date: nyDate, status, session_id: session.id, rounds,
    report: JSON.stringify(readReport(events) ?? null), failures: JSON.stringify(failures),
    made_with: `Made with ${owner}'s access.`, created_at: at,
  });
  const exists = (await db.report(MORNING, tenant, nyDate)) !== null;

  if (reason === "budget_reached" || reason === "requires_action" || reason === "terminated") {
    await record("failed", rounds, reason);
    return { outcome: "failed", rounds, failures: [] };
  }
  if (reason === "retries_exhausted" || reason === "refusal") {
    if (!exists) await store("needs_review", [`The run did not finish: ${reason}.`]);
    await record("needs_review", rounds, reason);
    return { outcome: "needs_review", rounds, failures: [] };
  }
  const failures = checkTriage(events);
  if (failures.length === 0) {
    if (exists) { await record("repeat", rounds); return { outcome: "repeat", rounds, failures }; }
    await store("posted", []);
    await record("posted", rounds);
    return { outcome: "posted", rounds, failures };
  }
  if (rounds < MAX_ROUNDS) {
    await record("checking", rounds + 1, failures.join(" "));
    await platform.sessions.events.send(session.id, { events: [{ type: "user.message", content: [{ type: "text", text: feedbackMessage(failures) }] }] });
    return { outcome: "checking", rounds: rounds + 1, failures };
  }
  if (!exists) await store("needs_review", failures);
  await record("needs_review", rounds, failures.join(" "));
  return { outcome: "needs_review", rounds, failures };
}

/** deployment_run.failed for the morning schedule: the run started no session. Recorded at once, so the
 *  portal can tell the company's people without waiting for the hourly reconcile. */
export async function recordNeverStarted(db: Store, runId: string, tenant: string, createdAt: string, detail: string, now: Date): Promise<void> {
  await db.setRun({ run_key: runId, deployment: MORNING, tenant_id: tenant, ny_date: newYorkDate(createdAt), rounds: 0,
    outcome: "not_started", detail, updated_at: now.toISOString() });
}
