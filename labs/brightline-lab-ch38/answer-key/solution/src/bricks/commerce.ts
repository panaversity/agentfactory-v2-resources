// Lab 38, Task 8: the commerce contract (38.6). The model may propose a payment; this code decides.
// Order of checks: the pay switch, then idempotency, then the record (amount and payee), then the mandate, then the cap on
// the day's total after this payment.
import { db } from "../db";
import { checkApproval } from "./approval";
import recorded from "../../fixtures/bricks/payments.json";

// The stand-ins this lab ships: the approved payables (the record every amount and payee comes from) and the signed mandate.
const PAYABLES: Record<string, { payee: string; amountUsd: string }> = recorded.invoices;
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
  // 2. Idempotency: one key is one payment, and one invoice is paid once, whatever key the request carries.
  const prior = await paidBefore(env, req);
  if (prior) return prior;
  // 3. The amount and the payee come from the record, never from the request or a model.
  const bill = PAYABLES[req.invoice];
  if (!bill) return refused(`${req.invoice} is not an approved payable`);
  if (bill.payee !== req.payee) return refused(`${req.invoice} is owed to ${bill.payee}, not ${req.payee}`);
  // 4. A mandate must cover this payee, this amount and today.
  const m = MANDATES.find((x) => x.tenantId === req.tenantId && x.payees.includes(bill.payee) && o.now < Date.parse(x.expiresAt));
  if (!m) return refused(`no mandate covers ${bill.payee}`);
  const amount = cents(bill.amountUsd);
  if (amount > cents(m.maxPerPaymentUsd)) return refused(`$${bill.amountUsd} is over the mandate's $${m.maxPerPaymentUsd} per payment`);
  // 5. The cap is checked on the result, what is already paid today plus this payment, in the same statement that records it.
  // Each payment takes the day's next number, and no two may share one. So when two arrive together, one gets no row
  // back, and tries again with the other's payment in the total.
  const day = new Date(o.now).toISOString().slice(0, 10);
  for (let attempt = 0; attempt < 5; attempt++) {
    const rows = await db(env).query(`insert into payments (key, tenant_id, invoice, payee, amount_cents, day, day_seq, status, mandate_id)
      select $1, $2, $3, $4, cast($5 as integer), $6, count(*) + 1, 'paid', $7 from payments where tenant_id = $2 and day = $6
      having coalesce(sum(amount_cents), 0) + cast($5 as integer) <= cast($8 as integer)
      on conflict do nothing returning key`, [req.key, req.tenantId, req.invoice, bill.payee, amount, day, m.id, cents(m.maxPerDayUsd)]);
    // The provider here is a stub, so the row is the payment. A real one's row says "sending" until its signed webhook arrives.
    if (rows.length) return { result: "paid", reason: `paid $${bill.amountUsd} to ${bill.payee} under ${m.id}` };
    const twin = await paidBefore(env, req);                   // the other request was for this same invoice
    if (twin) return twin;
    const [t] = await db(env).query(`select coalesce(sum(amount_cents), 0) as total from payments where tenant_id = $1 and day = $2`, [req.tenantId, day]);
    const after = Number(t.total) + amount;
    if (after > cents(m.maxPerDayUsd)) return refused(`today's total would be $${(after / 100).toFixed(2)}, over the $${m.maxPerDayUsd} daily cap`);
  }
  return refused("too many payments at the same moment; nothing sent, try again");
}

/** A payment already made with this key, or for this invoice under another key. */
async function paidBefore(env: Env, req: PaymentRequest): Promise<PaymentResult | null> {
  const found = await db(env).query(`select key, tenant_id, invoice from payments where key = $1 or (tenant_id = $2 and invoice = $3)`,
    [req.key, req.tenantId, req.invoice]);
  if (!found.length) return null;
  const same = found.find((p: any) => p.tenant_id === req.tenantId && p.invoice === req.invoice);
  if (!same) return { result: "refused", reason: `${req.key} was used for another payment` };
  return { result: "already_paid", reason: `${req.invoice} was paid before, with ${same.key}; nothing sent` };
}
