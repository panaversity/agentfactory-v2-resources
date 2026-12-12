// Lab 38, Task 6: what counts as an approval (38.5). A reply on WhatsApp or email is data. Only signed evidence
// from the approval page, bound to this exact action by its hash, unexpired and used once, approves anything.
import { unsign } from "../sign";
import { db } from "../db";

export type Evidence = { approver: string; role: string; method: string; nonce: string; approvedAt: string; expiresAt: string; actionHash: string };

/** SHA-256 of the action with its keys in a fixed order, so the same action always gives the same hash. */
export async function actionHash(action: Record<string, unknown>): Promise<string> {
  const canonical = JSON.stringify(Object.keys(action).sort().map((k) => [k, action[k]]));
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkApproval(env: Env, i: { action: Record<string, unknown>; evidence: unknown; now: number }) {
  const no = (reason: string) => ({ approved: false, reason });
  if (typeof i.evidence !== "string") return no("a message is data, not an approval; ask through the approval page");
  const e = await unsign<Evidence>(i.evidence, env.APPROVAL_SECRET);
  if (!e) return no("the evidence is not signed by the approval page");
  if (e.role !== "ap-manager") return no(`${e.approver} does not hold the approver role`);
  if (Date.parse(e.approvedAt) > i.now || Date.parse(e.expiresAt) <= i.now) return no("the evidence has expired or is not yet valid");
  if (e.actionHash !== (await actionHash(i.action))) return no("the evidence is for a different action");
  // Last, and in one statement: claim the nonce. A second use finds it taken.
  const rows = await db(env).query(`insert into used_nonces (nonce, approver) values ($1, $2) on conflict (nonce) do nothing returning nonce`, [e.nonce, e.approver]);
  if (!rows.length) return no("this evidence was already used");
  return { approved: true, reason: `approved by ${e.approver} (${e.method}) at ${e.approvedAt}` };
}
