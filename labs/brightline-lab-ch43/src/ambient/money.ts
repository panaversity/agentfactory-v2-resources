// Lab 38, Task 3: the model proposes; code checks (38.5). Dates, balances, amounts and the payroll rule come from the record.
export type Books = {
  asOf: string; balance: number;
  payroll: { amount: number; date: string };
  settlements: { date: string; amount: number }[];
  invoices: { supplier: string; invoice: string; amount: number }[];
};
export type BankLine = { id: string; at: string; kind: string; amount: number };
export type Option = { id: string; payDate: string; invoice: string; amount: number; label?: string };
export type Facts = ReturnType<typeof facts>;

const fmt = (n: number) => n.toLocaleString("en-US");

/** The balance now: the books' opening balance, plus every bank line since the books were taken, up to `at`. */
export function facts(books: Books, lines: BankLine[], at: string) {
  let balance = books.balance;
  for (const l of lines) {
    if (l.at <= books.asOf || l.at > at) continue; // already in the opening balance, or not yet happened
    balance += l.kind === "credit" ? l.amount : -l.amount;
  }
  return { at, balance, payroll: books.payroll, settlements: books.settlements };
}

/** The money on a date: today's balance, the settlements that will have arrived, less payroll once it is paid. */
export function balanceOn(f: Facts, date: string) {
  let b = f.balance;
  for (const s of f.settlements) if (s.date <= date) b += s.amount;
  if (f.payroll.date <= date) b -= f.payroll.amount;
  return b;
}

/** A real calendar date in YYYY-MM-DD form. "2026-11-31" and "tomorrow" are not dates, and a string comparison would not notice. */
export function isDate(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + "T00:00:00Z");
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

export function checkOption(f: Facts, o: Option, books: Books): { ok: boolean; reason?: string; leaves?: number } {
  if (!isDate(o.payDate)) return { ok: false, reason: `${o.payDate} is not a calendar date` };
  const inv = books.invoices.find((i) => i.invoice === o.invoice);
  if (!inv) return { ok: false, reason: `${o.invoice} is not in the record` };
  if (o.amount !== inv.amount) return { ok: false, reason: `the amount ${fmt(o.amount)} is not the record's ${fmt(inv.amount)} for ${o.invoice}` };
  if (o.payDate < f.at.slice(0, 10)) return { ok: false, reason: `${o.payDate} is in the past` };
  const leaves = balanceOn(f, o.payDate) - o.amount;
  const keep = o.payDate < f.payroll.date ? f.payroll.amount : 0;
  if (leaves < keep)
    return { ok: false, leaves, reason: `paying on ${o.payDate} leaves ${fmt(leaves)}, less than the ${fmt(f.payroll.amount)} payroll on ${f.payroll.date}` };
  return { ok: true, leaves };
}
