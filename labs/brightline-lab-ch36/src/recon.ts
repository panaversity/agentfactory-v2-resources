// Lab 34 answer key, Steps 2 and 5: the work inside each step of the reconciliation.
import acmeNov from "../fixtures/month/acme-2026-11.json";
import lahoreNov from "../fixtures/month/lahore-foods-2026-11.json";
import haikuMatch from "../fixtures/haiku/match.json";
import economyMatch from "../fixtures/economy/match.json";
import { db } from "./db";
import { CONTRACT } from "./contract";
import { coordinator } from "./coordinator";
import { cost, models, qwenTiers } from "./model";
import { b64url, sign, unsign } from "./sign";

type Inv = { id: string; supplier: string; amount: string; po: string; date: string };
type Order = { po: string; supplier: string; amount: string };
const MONTHS: Record<string, { invoices: Inv[]; orders: Order[] }> = {
  "acme-2026-11": acmeNov as any, "lahore-foods-2026-11": lahoreNov as any,
};
const MATCH: Record<string, any> = { haiku: haikuMatch, economy: economyMatch };

/** Steps 1 and 2: the fake accounting system. Return IDs and totals, keep the records here. */
export function fetchInvoices(client: string, month: string) {
  const m = MONTHS[`${client}-${month}`];
  if (!m) throw new Error(`no records for ${client} ${month}`);
  return { count: m.invoices.length, total: m.invoices.reduce((s, i) => s + Number(i.amount), 0).toFixed(2) };
}
export function fetchOrders(client: string, month: string) {
  const m = MONTHS[`${client}-${month}`];
  return { count: m.orders.length };
}

/** Step 3: clean dates, amounts and supplier names. */
export function normalize(client: string, month: string) {
  const m = MONTHS[`${client}-${month}`];
  const clean = (s: string) => s.toLowerCase().replace(/\b(inc|ltd|llc)\b\.?/g, "").replace(/\s+/g, " ").trim();
  return {
    invoices: m.invoices.map((i) => ({ id: i.id, supplier: clean(i.supplier), amount: Math.round(Number(i.amount) * 100), po: i.po })),
    orders: m.orders.map((o) => ({ po: o.po, supplier: clean(o.supplier), amount: Math.round(Number(o.amount) * 100) })),
  };
}

/** Step 4: match by rule. Exact PO and amount: matched. PO but a different amount by more
 *  than $1: an exception. Anything else is unclear and may go to the model. */
export function matchByRule(c: ReturnType<typeof normalize>) {
  const byPo = new Map(c.orders.map((o) => [o.po, o]));
  const matched: string[] = [], exceptions: { id: string; why: string }[] = [], unclear: string[] = [];
  for (const i of c.invoices) {
    const o = i.po ? byPo.get(i.po) : undefined;
    if (o && o.amount === i.amount) matched.push(i.id);
    else if (o && Math.abs(o.amount - i.amount) > 100) exceptions.push({ id: i.id, why: `amount differs from ${o.po}` });
    else unclear.push(i.id);
  }
  return { matched, exceptions, unclear };
}

const price = (model: string) => (model === "economy" ? qwenTiers.short : models.haiku.peak);

/** Step 5: ask the model about unclear cases only, inside a budget. Each call reserves
 *  first with the worker's coordinator, and is settled with its real cost. */
export async function suggestMatches(env: Env, unclear: string[], budgetUsd: number, workerId?: string) {
  const fixture = MATCH[env.MODEL ?? "haiku"];
  const perCall = cost({ inputM: fixture.usage.input / 1e6, outputM: fixture.usage.output / 1e6 }, price(env.MODEL));
  const suggested: { id: string; po: string; reason: string }[] = [], needsPerson: { id: string; why: string }[] = [];
  let spent = 0;
  for (const id of unclear) {
    if (spent + perCall > budgetUsd) { needsPerson.push({ id, why: "model budget used up" }); continue; }
    const r = await coordinator(env, workerId).reserve(perCall, `reconcile model step ${id}`);
    if (!r.ok) { needsPerson.push({ id, why: "worker's monthly budget used up" }); continue; }
    const a = fixture.answers[id];                    // the recorded answer for this invoice
    await coordinator(env, workerId).settle(r.id, perCall);
    spent += perCall;
    if (a?.po) suggested.push({ id, po: a.po, reason: a.reason });
    else needsPerson.push({ id, why: a?.reason ?? "no suggestion" });
  }
  return { suggested, needsPerson, costUsd: Number(spent.toFixed(6)) };
}

/** Step 6: the report, and its hash. The hash is what the reviewer approves. */
export async function writeReport(processId: string, m: ReturnType<typeof matchByRule>, s: Awaited<ReturnType<typeof suggestMatches>>) {
  const body = { processId, matched: m.matched.length, exceptions: m.exceptions, suggested: s.suggested, needsPerson: s.needsPerson, modelCostUsd: s.costUsd };
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(body)));
  return { ...body, hash: "sha256:" + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("") };
}

export type ReviewToken = { processId: string; client: string; reviewer: string; reportHash: string; exp: number; tokenId: string };

/** Step 7: a signed, single-use review link that names the reviewer and the report's hash. */
export async function requestReview(env: Env, processId: string, client: string, reportHash: string, now = Date.now()) {
  const reviewer = CONTRACT.reportReviewers[client]?.[0];
  if (!reviewer) throw new Error(`no reviewer for ${client} in the role contract`);
  const t: ReviewToken = { processId, client, reviewer, reportHash, exp: now + CONTRACT.reviewWaitDays * 86_400_000, tokenId: crypto.randomUUID() };
  const token = await sign(t, env.APPROVAL_SECRET);
  return { reviewer, link: `${env.BASE_URL ?? "http://localhost:8787"}/review?token=${token}` };
}

/** The check after the wait: the five checks of 34.6. */
export async function checkReview(env: Env, payload: { token: string; approved: boolean; reason?: string },
                                  expected: { processId: string; client: string; reportHash: string; workerId?: string }) {
  const t = await unsign<ReviewToken>(payload.token, env.APPROVAL_SECRET);
  if (!t) return { approved: false, reason: "the review link is not valid" };                          // who (signed)
  if (!(CONTRACT.reportReviewers[expected.client] ?? []).includes(t.reviewer))
    return { approved: false, reason: `${t.reviewer} may not approve reports for ${expected.client}` };  // allowed
  if (t.processId !== expected.processId || t.reportHash !== expected.reportHash)
    return { approved: false, reason: "the approval is for a different report" };                       // exactly what
  if (t.exp < Date.now()) return { approved: false, reason: "the review link has expired" };            // still valid
  // Used once: the /review endpoint claims the link before it sends the event (claimReviewToken),
  // so a second click never reaches the Workflow. Here we only confirm the claim exists.
  const [claimed] = await db(env).query(`select token_id from used_review_tokens where token_id = $1`, [t.tokenId]);
  if (!claimed) return { approved: false, reason: "the review link was not claimed" };
  if (await coordinator(env, expected.workerId).isRevoked()) return { approved: false, reason: "the worker was revoked" };  // not revoked
  if (!payload.approved) return { approved: false, reason: `rejected by ${t.reviewer}: ${payload.reason ?? ""}`.trim() };
  return { approved: true, by: t.reviewer };
}

/** The /review endpoint: check the signature, claim the link once, and only then send the event. */
export async function claimReviewToken(env: Env, token: string) {
  const t = await unsign<ReviewToken>(token, env.APPROVAL_SECRET);
  if (!t) return { error: "invalid link" as const };
  const fresh = await db(env).query(`insert into used_review_tokens (token_id) values ($1)
    on conflict (token_id) do nothing returning token_id`, [t.tokenId]);
  if (!fresh.length) return { error: "link already used" as const };
  return { token: t };
}

/** Step 9: publish once. The key makes a second run of this step a no-op. */
export async function publish(env: Env, processId: string, reportHash: string) {
  const rows = await db(env).query(`insert into publications (key, process_id, report_hash) values ($1, $2, $3)
    on conflict (key) do nothing returning key`, [`${processId}:publish`, processId, reportHash]);
  return { published: true, first: rows.length > 0 };
}

export async function publications(env: Env, processId: string) {
  return db(env).query(`select key, report_hash from publications where process_id = $1`, [processId]);
}

export { b64url };
