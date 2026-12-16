// Lab 34 answer key, Step 6: one coordinator per worker. Every method reads and writes the
// object's own SQLite with no await in between, so no other call can run in the middle.
import { DurableObject } from "cloudflare:workers";
import { CONTRACT } from "./contract";

export class Coordinator extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const s = ctx.storage.sql;
    s.exec(`CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY CHECK (id = 1), limit_micro INTEGER, spent_micro INTEGER)`);
    s.exec(`INSERT OR IGNORE INTO budget VALUES (1, ?, 0)`, Math.round(CONTRACT.monthlyModelBudgetUsd * 1e6));
    s.exec(`CREATE TABLE IF NOT EXISTS reservations (id TEXT PRIMARY KEY, amount_micro INTEGER, purpose TEXT, settled INTEGER)`);
    s.exec(`CREATE TABLE IF NOT EXISTS locks (resource TEXT PRIMARY KEY, holder TEXT, expires_at INTEGER)`);
    s.exec(`CREATE TABLE IF NOT EXISTS flags (name TEXT PRIMARY KEY, value TEXT)`);
    s.exec(`CREATE TABLE IF NOT EXISTS outbox (event_id TEXT PRIMARY KEY, kind TEXT, body TEXT, sent INTEGER)`);
    // Lab 36: learning has its own budget, apart from the budget for doing the work.
    s.exec(`CREATE TABLE IF NOT EXISTS learning_budget (month TEXT PRIMARY KEY, limit_micro INTEGER, spent_micro INTEGER)`);
    s.exec(`CREATE TABLE IF NOT EXISTS learning_reservations (id TEXT PRIMARY KEY, month TEXT, amount_micro INTEGER, purpose TEXT, settled INTEGER)`);
  }

  // ---- Lab 36, Step 7: the learning budget, per month. Same rule: no await between read and write.
  private lb(month: string, limitUsd: number) {
    this.sql.exec(`INSERT OR IGNORE INTO learning_budget VALUES (?, ?, 0)`, month, Math.round(limitUsd * 1e6));
    return this.sql.exec(`SELECT limit_micro, spent_micro FROM learning_budget WHERE month = ?`, month).one() as any;
  }
  /** Reserve before a learning call. `safety` lets a correctness or safety fix go over the limit, recorded. */
  reserveLearning(month: string, limitUsd: number, amountUsd: number, purpose: string, safety = false) {
    const b = this.lb(month, limitUsd);
    const amount = Math.round(amountUsd * 1e6);
    if (b.spent_micro + amount > b.limit_micro && !safety) return { ok: false as const, reason: "the learning budget for the month is used up" };
    const id = crypto.randomUUID();
    this.sql.exec(`INSERT INTO learning_reservations VALUES (?, ?, ?, ?, 0)`, id, month, amount, purpose + (safety ? " (safety fix)" : ""));
    this.sql.exec(`UPDATE learning_budget SET spent_micro = spent_micro + ? WHERE month = ?`, amount, month);
    return { ok: true as const, id };
  }
  settleLearning(id: string, actualUsd: number) {
    const r = this.sql.exec(`SELECT month, amount_micro, settled FROM learning_reservations WHERE id = ?`, id).toArray()[0] as any;
    if (!r || r.settled) return { ok: false };
    const actual = Math.round(actualUsd * 1e6);
    this.sql.exec(`UPDATE learning_budget SET spent_micro = spent_micro - ? + ? WHERE month = ?`, r.amount_micro, actual, r.month);
    this.sql.exec(`UPDATE learning_reservations SET settled = 1, amount_micro = ? WHERE id = ?`, actual, id);
    return { ok: true };
  }
  learningBudget(month: string, limitUsd: number) {
    const b = this.lb(month, limitUsd);
    return { month, limitUsd: b.limit_micro / 1e6, spentUsd: b.spent_micro / 1e6 };
  }
  setLearningSpent(month: string, limitUsd: number, spentUsd: number) {
    this.lb(month, limitUsd);
    this.sql.exec(`UPDATE learning_budget SET spent_micro = ? WHERE month = ?`, Math.round(spentUsd * 1e6), month);
    return this.learningBudget(month, limitUsd);
  }

  // ---- Lab 36: named flags, such as the running canary
  flag(name: string): string | null {
    return ((this.sql.exec(`SELECT value FROM flags WHERE name = ?`, name).toArray()[0] as any)?.value) ?? null;
  }
  setFlag(name: string, value: string | null) {
    if (value === null) this.sql.exec(`DELETE FROM flags WHERE name = ?`, name);
    else this.sql.exec(`INSERT OR REPLACE INTO flags VALUES (?, ?)`, name, value);
    return { ok: true };
  }

  // ---- Lab 36: test faults (npm run inject -- canary-error)
  inject(fault: string) { this.sql.exec(`INSERT OR REPLACE INTO flags VALUES (?, '1')`, `fault:${fault}`); return { injected: fault }; }
  takeFault(fault: string): boolean {
    const had = this.sql.exec(`SELECT 1 FROM flags WHERE name = ?`, `fault:${fault}`).toArray().length > 0;
    if (had) this.sql.exec(`DELETE FROM flags WHERE name = ?`, `fault:${fault}`);
    return had;
  }

  // ---- budget
  reserve(amountUsd: number, purpose: string) {
    const b = this.sql.exec(`SELECT limit_micro, spent_micro FROM budget`).one() as any; // no await:
    const amount = Math.round(amountUsd * 1e6);                                          // nothing runs
    if (b.spent_micro + amount > b.limit_micro) return { ok: false as const };           // in between
    const id = crypto.randomUUID();
    this.sql.exec(`INSERT INTO reservations VALUES (?, ?, ?, 0)`, id, amount, purpose);
    this.sql.exec(`UPDATE budget SET spent_micro = spent_micro + ?`, amount);
    return { ok: true as const, id };
  }
  /** Replace a reservation with what was really spent. Settling twice changes nothing. */
  settle(reservationId: string, actualUsd: number) {
    const r = this.sql.exec(`SELECT amount_micro, settled FROM reservations WHERE id = ?`, reservationId).toArray()[0] as any;
    if (!r || r.settled) return { ok: false };
    const actual = Math.round(actualUsd * 1e6);
    this.sql.exec(`UPDATE budget SET spent_micro = spent_micro - ? + ?`, r.amount_micro, actual);
    this.sql.exec(`UPDATE reservations SET settled = 1, amount_micro = ? WHERE id = ?`, actual, reservationId);
    return { ok: true };
  }
  budget() {
    const b = this.sql.exec(`SELECT limit_micro, spent_micro FROM budget`).one() as any;
    return { limitUsd: b.limit_micro / 1e6, spentUsd: b.spent_micro / 1e6 };
  }
  /** For tests and for a person raising the budget: set the limit, and optionally reset spending. */
  setBudget(limitUsd: number, spentUsd?: number) {
    this.sql.exec(`UPDATE budget SET limit_micro = ?`, Math.round(limitUsd * 1e6));
    if (spentUsd !== undefined) this.sql.exec(`UPDATE budget SET spent_micro = ?`, Math.round(spentUsd * 1e6));
    return this.budget();
  }

  // ---- locks, each with an expiry
  lock(resource: string, holder: string, ttlMs = CONTRACT.lockTtlMs) {
    const now = Date.now();
    const l = this.sql.exec(`SELECT holder, expires_at FROM locks WHERE resource = ?`, resource).toArray()[0] as any;
    if (l && l.holder !== holder && l.expires_at > now) return { ok: false, heldBy: l.holder };
    this.sql.exec(`INSERT OR REPLACE INTO locks VALUES (?, ?, ?)`, resource, holder, now + ttlMs);
    return { ok: true };
  }
  unlock(resource: string, holder: string) {
    this.sql.exec(`DELETE FROM locks WHERE resource = ? AND holder = ?`, resource, holder);
    return { ok: true };
  }

  // ---- the one flag that stops everything
  isRevoked(): boolean {
    return this.sql.exec(`SELECT 1 FROM flags WHERE name = 'revoked'`).toArray().length > 0;
  }
  revoke(reason: string, by = "unknown") {
    this.sql.exec(`INSERT OR REPLACE INTO flags VALUES ('revoked', ?)`, JSON.stringify({ reason, by, at: Date.now() }));
    this.queue("revoked", { reason, by });
    return { revoked: true };
  }
  unrevoke(by = "unknown") {
    this.sql.exec(`DELETE FROM flags WHERE name = 'revoked'`);
    this.queue("unrevoked", { by });
    return { revoked: false };
  }

  // ---- releases: compare and swap
  activeRelease(): string {
    return ((this.sql.exec(`SELECT value FROM flags WHERE name = 'release'`).toArray()[0] as any)?.value) ?? "33.1";
  }
  activateRelease(newId: string, expectedCurrentId: string) {
    if (this.activeRelease() !== expectedCurrentId) return { ok: false, current: this.activeRelease() }; // compare...
    this.sql.exec(`INSERT OR REPLACE INTO flags VALUES ('release', ?)`, newId);                          // ...and swap
    this.queue("release-activated", { newId, previous: expectedCurrentId });
    return { ok: true };
  }

  // ---- Lab 35, deletion: the reservations name the conversation; that is lineage too
  forgetPurpose(conversation: string): number {
    const n = Number(this.sql.exec(`SELECT count(*) AS n FROM reservations WHERE purpose LIKE ?`, `%${conversation}%`).one().n);
    this.sql.exec(`UPDATE reservations SET purpose = 'deleted conversation' WHERE purpose LIKE ?`, `%${conversation}%`);
    return n;
  }
  mentions(text: string): boolean {
    return this.sql.exec(`SELECT 1 FROM reservations WHERE purpose LIKE ? UNION ALL SELECT 1 FROM locks WHERE holder LIKE ?`, `%${text}%`, `%${text}%`).toArray().length > 0;
  }

  // ---- the lasting record goes to Postgres through an outbox (34.5)
  private queue(kind: string, body: object) {
    this.sql.exec(`INSERT INTO outbox VALUES (?, ?, ?, 0)`, `coord:${kind}:${crypto.randomUUID()}`, kind, JSON.stringify(body));
  }
  pendingOutbox() { return this.sql.exec(`SELECT event_id AS eventId, kind, body FROM outbox WHERE sent = 0`).toArray(); }
  markSent(eventId: string) { this.sql.exec(`UPDATE outbox SET sent = 1 WHERE event_id = ?`, eventId); }
}

/** One coordinator per worker (Lab 35: per platform worker, such as ap-acme). */
export const coordinator = (env: Env, workerId: string = CONTRACT.workerId) => env.COORDINATOR.getByName(`coordinator-${workerId}`);
