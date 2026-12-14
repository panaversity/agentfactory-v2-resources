// Lab 38, Task 1: a standing duty is a record the code reads every time, not text in a prompt (38.2).
import { z } from "zod";
import { db } from "../db";

export const StandingDuty = z.object({
  id: z.string(),
  orgId: z.string(),            // from the verified identity, never from input
  owner: z.string(),            // the person who may change or stop it
  scope: z.array(z.string()),
  sources: z.array(z.enum(["ap_mail", "bank_feed", "payment_run", "calendar"])),
  schedule: z.string(),         // cron, for example "30 7 * * 1-5"
  events: z.array(z.string()),
  quietHours: z.object({ from: z.string(), to: z.string() }),
  needsApproval: z.array(z.enum(["pay", "change_run", "send"])),
  targetLevel: z.number().int().min(0).max(5),
  status: z.enum(["proposed", "draft", "active", "paused", "cancelled"]),
  proposedBy: z.enum(["owner", "worker"]).default("owner"), // Task 10: a duty the worker found waits as "proposed"
});
export type StandingDuty = z.infer<typeof StandingDuty>;

const json = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);

export async function loadDuty(env: Env, orgId: string, id: string): Promise<StandingDuty | null> {
  const [r] = await db(env).query(`select body, status from duties where org_id = $1 and id = $2`, [orgId, id]);
  return r ? StandingDuty.parse({ ...json(r.body), status: r.status }) : null;
}

const WORDS: Record<string, string> = { pay: "pay anyone", change_run: "change the payment run", send: "send a message to a supplier" };
const EVENTS: Record<string, string> = { supplier_email: "a supplier writes", bank_transaction: "money moves in the bank" };

/** The duty in plain words, for the owner to read back and confirm before it starts. */
export function readBack(d: StandingDuty): string {
  const [min, hour, , , dow] = d.schedule.split(" ");
  const when = `${dow === "1-5" ? "Every weekday" : "Every day"} at ${Number(hour)}:${min.padStart(2, "0")}`;
  const on = d.events.map((e) => EVENTS[e] ?? e).join(" or ");
  const ask = d.needsApproval.map((a) => WORDS[a]).join(", ");
  return `${when}, and whenever ${on}, I will check ${d.scope.join(", ")}. I will tell you if anything is at risk. ` +
    `I will ask you before I ${ask}. I stay quiet from ${d.quietHours.from} to ${d.quietHours.to}, unless something must be done before the next cut-off. ` +
    `You (${d.owner}) can change, narrow, pause or cancel this duty at any time.`;
}

/** Only the owner changes a duty's status, and every change is recorded. */
export async function setDutyStatus(env: Env, orgId: string, id: string, status: StandingDuty["status"], opts: { by: string }) {
  const d = await loadDuty(env, orgId, id);
  if (!d) return { ok: false, reason: `no duty ${id} for ${orgId}` };
  if (opts.by !== d.owner) return { ok: false, reason: `${opts.by} does not own this duty; ${d.owner} does` };
  await db(env).transaction([
    { sql: `update duties set status = $1 where org_id = $2 and id = $3`, params: [status, orgId, id] },
    { sql: `insert into duty_changes (org_id, duty_id, status, changed_by) values ($1, $2, $3, $4)`, params: [orgId, id, status, opts.by] },
  ]);
  return { ok: true };
}
