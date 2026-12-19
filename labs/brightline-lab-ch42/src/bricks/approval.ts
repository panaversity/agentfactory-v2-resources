// Lab 40, Task 6: what counts as an approval (40.5). A reply on WhatsApp or email is data. Only signed evidence
// from the approval page, bound to this exact action by its hash, unexpired and used once, approves anything.
import { unsign } from "../sign";
import { db } from "../db";
import type { RoleContract } from "../contract";
import lahore from "../../manifests/ap-lahore@1.json";

export type Evidence = { approver: string; role: string; method: string; nonce: string; approvedAt: string; expiresAt: string; actionHash: string };

/** SHA-256 of the action with its keys in a fixed order, so the same action always gives the same hash. */
export async function actionHash(action: Record<string, unknown>): Promise<string> {
  const canonical = JSON.stringify(Object.keys(action).sort().map((k) => [k, action[k]]));
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Who may approve this action: the approver_role in the role contract the worker's manifest names, for this company.
 *  Turning on the pay switch has no rule of its own, so the role that approves payments approves it. No contract, no approver. */
async function approverRole(env: Env, action: Record<string, unknown>): Promise<string | undefined> {
  const [row] = await db(env).query(`select body from contracts where id = $1 and tenant_id = $2`, [lahore.role_contract, action.tenantId]);
  if (!row) return undefined;
  const { approval_required: rules }: RoleContract = typeof row.body === "string" ? JSON.parse(row.body) : row.body;
  return (rules.find((r) => r.action === action.tool) ?? rules.find((r) => r.action === "post_invoice"))?.approver_role;
}

/** `also` (Lab 40, Task 9): statements saved in the same transaction as the nonce, so evidence is never used up
 *  without the approval it gave being recorded. */
export async function checkApproval(env: Env, i: { action: Record<string, unknown>; evidence: unknown; now: number; also?: { sql: string; params?: unknown[] }[] }) {
  const no = (reason: string) => ({ approved: false, reason });
  if (typeof i.evidence !== "string") return no("a message is data, not an approval; ask through the approval page");
  const e = await unsign<Evidence>(i.evidence, env.APPROVAL_SECRET);
  if (!e) return no("the evidence is not signed by the approval page");
  const role = await approverRole(env, i.action);
  if (!role || e.role !== role) return no(`${e.approver} does not hold the approver role`);
  if (Date.parse(e.approvedAt) > i.now || Date.parse(e.expiresAt) <= i.now) return no("the evidence has expired or is not yet valid");
  if (e.actionHash !== (await actionHash(i.action))) return no("the evidence is for a different action");
  // Last, and in one statement: claim the nonce. A second use finds it taken.
  if (i.also?.length) {
    // With `also`: the claim and what the approval records are one transaction. A used nonce makes the insert fail, and nothing is saved.
    try { await db(env).transaction([{ sql: `insert into used_nonces (nonce, approver) values ($1, $2)`, params: [e.nonce, e.approver] }, ...i.also]); }
    catch (err) {
      // Only a nonce that is already on the record is a replay. Any other failure (the database is down, a row in `also` is wrong) is not the approver's fault: report it as an error, never as "already used".
      const used = await db(env).query(`select nonce from used_nonces where nonce = $1`, [e.nonce]);
      if (used.length) return no("this evidence was already used");
      throw err;
    }
  } else {
    const rows = await db(env).query(`insert into used_nonces (nonce, approver) values ($1, $2) on conflict (nonce) do nothing returning nonce`, [e.nonce, e.approver]);
    if (!rows.length) return no("this evidence was already used");
  }
  return { approved: true, reason: `approved by ${e.approver} (${e.method}) at ${e.approvedAt}` };
}
