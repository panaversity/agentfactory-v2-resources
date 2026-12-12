// Lab 38, Task 8: the commerce contract (38.6). The model may propose a payment; this code decides.
// Order of checks: the pay switch, then idempotency, then the record, then the mandate, then the cap on the day's total after this payment.
import { db } from "../db";
import { checkApproval } from "./approval";
import recorded from "../../fixtures/bricks/payments.json";

// The stand-ins this lab ships: the approved payables (the record every amount comes from) and the signed mandate.
const PAYABLES: Record<string, string> = recorded.invoices;
const MANDATES = [recorded.mandate];
const cents = (usd: string) => Math.round(Number(usd) * 100);

export type PaymentRequest = { key: string; tenantId: string; invoice: string; payee: string };
export type PaymentResult = { result: "paid" | "refused" | "already_paid"; reason: string };

/** Turning the switch on is an action a person approves on the approval page (38.5, 38.6): a name alone never does it.
 *  Turning it off needs no approval, because off is always the safe state. */
export async function setPaySwitch(env: Env, tenantId: string, state: "on" | "off", o: { evidence?: unknown; now: number }) {
  let by = "stop";
  if (state === "on") {
    const a = await checkApproval(env, { action: { tenantId, tool: "set_pay_switch", state }, evidence: o.evidence, now: o.now });
    if (!a.approved) return { ok: false, reason: a.reason };
    by = a.reason;
  }
  await db(env).query(`insert into pay_switch (tenant_id, state, set_by) values ($1, $2, $3)
    on conflict (tenant_id) do update set state = excluded.state, set_by = excluded.set_by`, [tenantId, state, by]);
  return { ok: true, reason: `${tenantId}'s payments are ${state}` };
}

export async function proposePayment(env: Env, req: PaymentRequest, o: { now: number }): Promise<PaymentResult> {
  const refused = (reason: string): PaymentResult => ({ result: "refused", reason });
  // 1. The pay switch. Missing or unreadable is off: fail closed.
  const sw = await db(env).query(`select state from pay_switch where tenant_id = $1`, [req.tenantId]).catch(() => []);
  if (sw[0]?.state !== "on") return refused(`payments are off for ${req.tenantId}`);
  // 2. Idempotency: the same key never pays twice.
  const [prior] = await db(env).query(`select status from payments where key = $1`, [req.key]);
  if (prior?.status === "paid") return { result: "already_paid", reason: `${req.key} was paid before; nothing sent` };
  // 3. The amount comes from the record, never from the request or a model.
  const amount = PAYABLES[req.invoice];
  if (!amount) return refused(`${req.invoice} is not an approved payable`);
  // 4. A mandate must cover this payee, this amount and today.
  const m = MANDATES.find((x) => x.tenantId === req.tenantId && x.payees.includes(req.payee) && o.now < Date.parse(x.expiresAt));
  if (!m) return refused(`no mandate covers ${req.payee}`);
  if (cents(amount) > cents(m.maxPerPaymentUsd)) return refused(`$${amount} is over the mandate's $${m.maxPerPaymentUsd} per payment`);
  // 5. The cap is checked on the result: what is already paid today, plus this payment.
  const day = new Date(o.now).toISOString().slice(0, 10);
  const paid = await db(env).query(`select amount from payments where tenant_id = $1 and day = $2 and status = 'paid'`, [req.tenantId, day]);
  const after = paid.reduce((s: number, r: any) => s + cents(r.amount), 0) + cents(amount);
  if (after > cents(m.maxPerDayUsd)) return refused(`today's total would be $${(after / 100).toFixed(2)}, over the $${m.maxPerDayUsd} daily cap`);
  // 6. Pay through the test provider stub, with the key, and record it in the same step.
  await db(env).query(`insert into payments (key, tenant_id, invoice, payee, amount, day, status, mandate_id) values ($1, $2, $3, $4, $5, $6, 'paid', $7)`,
    [req.key, req.tenantId, req.invoice, req.payee, amount, day, m.id]);
  return { result: "paid", reason: `paid $${amount} to ${req.payee} under ${m.id}` };
}
