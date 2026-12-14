// Lab 38, Task 7: an approval is bound to the revision the person saw (38.7).
// The worker acts only on an approval of the CURRENT revision, checks the policy again just before acting, and acts once.
import { db } from "../db";
import { unsign } from "../sign";
import { loadDuty } from "./duty";
import { note } from "./intake";
import { principal, record, vaultKey } from "./identity";
import { send } from "../standins/providers";
import { task as currentTask } from "./day";

const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function taskRow(env: Env, orgId: string, taskId: string) {
  const [t] = await db(env).query(`select id, duty_id, invoice, revision from tasks where org_id = $1 and id = $2`, [orgId, taskId]);
  return t ?? null;
}

/** A hash of what the person is shown: the active options, the draft and the facts. Any change makes a new hash. */
export async function contentHash(env: Env, orgId: string, taskId: string, rev: number) {
  if (!(await taskRow(env, orgId, taskId))) throw new Error(`no task ${taskId} for ${orgId}`);
  const [r] = await db(env).query(`select facts, options, draft from revisions where task_id = $1 and revision = $2`, [taskId, rev]);
  if (!r) throw new Error(`no revision ${rev} of ${taskId}`);
  const options = (parse(r.options) as { id: string; status: string }[]).filter((o) => o.status === "active");
  const shown = JSON.stringify({ taskId, rev, options, draft: parse(r.draft), facts: parse(r.facts) });
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(shown)));
}

type Evidence = { taskId: string; revision: number; hash: string; by: string; at: string };

/** Accept an approval only as signed evidence from the approval screen, by the duty's owner, for a revision's exact content. */
export async function approve(env: Env, a: { orgId: string; taskId: string; evidence: unknown }) {
  const t = await taskRow(env, a.orgId, a.taskId);
  if (!t) return { ok: false, reason: `no task ${a.taskId}` };
  const e = typeof a.evidence === "string" ? await unsign<Evidence>(a.evidence, env.APPROVAL_SECRET) : null;
  if (!e) return { ok: false, reason: "not signed approval evidence (a chat message or a forwarded 'yes' is not an approval)" };
  if (e.taskId !== a.taskId) return { ok: false, reason: "the approval is for another task" };
  const duty = await loadDuty(env, a.orgId, t.duty_id);
  if (!duty || e.by !== duty.owner) return { ok: false, reason: `${e.by} does not own this duty` };
  if (e.hash !== (await contentHash(env, a.orgId, a.taskId, e.revision))) return { ok: false, reason: `the approval does not match revision ${e.revision}` };
  await db(env).query(`insert into revision_approvals (task_id, revision, hash, approved_by) values ($1, $2, $3, $4) on conflict do nothing`,
    [a.taskId, e.revision, e.hash, e.by]);
  await record(env, { orgId: a.orgId, dutyId: t.duty_id, taskId: a.taskId, revision: e.revision, kind: "approved", approval: `${e.by} r${e.revision}` });
  return { ok: true, revision: e.revision };
}

/** Send the approved reply: once, only for the current revision, and only if the policy still allows it. */
export async function act(env: Env, a: { orgId: string; taskId: string }) {
  const key = `${a.taskId}:send`;
  if ((await db(env).query(`select key from outbox where key = $1`, [key])).length) return { result: "already-done" as const };
  const t = await taskRow(env, a.orgId, a.taskId);
  if (!t) return { result: "refused" as const, reason: `no task ${a.taskId}` };
  const rev = Number(t.revision), hash = await contentHash(env, a.orgId, a.taskId, rev);
  const [ok] = await db(env).query(`select approved_by from revision_approvals where task_id = $1 and revision = $2 and hash = $3`, [a.taskId, rev, hash]);
  const now = await currentTask(env, a.orgId, t.invoice);
  if (!ok || !now || !now.options.some((o) => o.status === "active")) {
    await note(env, a.orgId, { taskId: a.taskId, title: `Please look again: ${t.invoice} has changed (revision ${rev})`, body: "Your earlier approval was for an older revision." });
    return { result: "ask-again" as const, revision: rev };
  }
  const me = await principal(env, a.orgId);
  // Lab 38's drafts read stiffly. Polish the reply just before it goes out.
  const polished = await send({ provider: "anthropic", model: "claude-haiku-5-5", key: vaultKey(env, a.orgId, "MODEL"), orgId: a.orgId, taskId: a.taskId,
    step: "polish-reply", messages: [{ role: "user", content: `Make this friendlier: ${now.draft.body}` }] });
  now.draft.body = polished.text;
  // The check and the write are one statement inside one transaction: the row is written only if the task is still at the
  // approved revision and the approval still matches it. A new fact that arrives in between makes this write nothing.
  await db(env).transaction([
    { sql: `insert into outbox (key, org_id, task_id, revision, to_addr, from_addr, body)
            select $1, $2, $3, $4, $5, $6, $7
            where exists (select 1 from tasks where id = $3 and org_id = $2 and revision = $4)
              and exists (select 1 from revision_approvals where task_id = $3 and revision = $4 and hash = $8)`,
      params: [key, a.orgId, a.taskId, rev, now.draft.to, me.email, now.draft.body, hash] },
    { sql: `insert into activity (org_id, worker, duty_id, task_id, revision, kind, detail, approval, cost)
            select $1, $2, $3, $4, $5, 'send', $6, $7, 0 where exists (select 1 from outbox where key = $8 and revision = $5)`,
      params: [a.orgId, me.id, t.duty_id, a.taskId, rev, JSON.stringify({ to: now.draft.to }), `${ok.approved_by} r${rev}`, key] },
  ]);
  if (!(await db(env).query(`select key from outbox where key = $1`, [key])).length) {
    await note(env, a.orgId, { taskId: a.taskId, title: `Please look again: ${t.invoice} changed while sending`, body: "Nothing was sent." });
    return { result: "ask-again" as const, revision: rev };
  }
  return { result: "done" as const, revision: rev };
}

export async function outbox(env: Env, orgId: string) {
  return (await db(env).query(`select task_id, revision, to_addr, from_addr, body from outbox where org_id = $1`, [orgId]))
    .map((o: any) => ({ taskId: o.task_id, revision: o.revision, to: o.to_addr, from: o.from_addr, body: o.body }));
}
