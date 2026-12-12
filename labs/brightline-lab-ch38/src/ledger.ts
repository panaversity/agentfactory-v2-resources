// The test ledger: Brightline's accounting system, as a separate Durable Object.
// The lab ships this file. Its state survives a crash of the worker.
import { DurableObject } from "cloudflare:workers";

export class Ledger extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS posts (key TEXT PRIMARY KEY, invoice TEXT, release TEXT, at INTEGER)`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS calls (invoice TEXT, at INTEGER)`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS flags (name TEXT PRIMARY KEY, value INTEGER)`);
  }
  /** Idempotent: the same key twice posts once. */
  post(key: string, invoice: string, release = ""): { posted: boolean } {
    this.ctx.storage.sql.exec(`INSERT INTO calls VALUES (?, ?)`, invoice, Date.now());
    if (this.ctx.storage.sql.exec(`SELECT 1 FROM posts WHERE key = ?`, key).toArray().length) return { posted: false };
    this.ctx.storage.sql.exec(`INSERT INTO posts VALUES (?, ?, ?, ?)`, key, invoice, release, Date.now());
    return { posted: true };
  }
  isPosted(invoice: string): boolean {
    return this.ctx.storage.sql.exec(`SELECT 1 FROM posts WHERE invoice = ?`, invoice).toArray().length > 0;
  }
  report() {
    return {
      posts: this.ctx.storage.sql.exec(`SELECT invoice, key, release FROM posts`).toArray(),
      postCalls: Number(this.ctx.storage.sql.exec(`SELECT count(*) AS c FROM calls`).one().c),
    };
  }
  /** `npm run crash` sets this: the next post is followed by a crash of the worker.
   *  `npm run crash -- after-create` (Lab 34): the next Workflow start is followed by a crash. */
  armCrash(point = "post") { this.ctx.storage.sql.exec(`INSERT OR REPLACE INTO flags VALUES (?, 1)`, `crash_after_${point}`); }
  takeCrash(point = "post"): boolean {
    const name = `crash_after_${point}`;
    const row = this.ctx.storage.sql.exec(`SELECT value FROM flags WHERE name = ?`, name).toArray()[0] as any;
    if (!row?.value) return false;
    this.ctx.storage.sql.exec(`UPDATE flags SET value = 0 WHERE name = ?`, name);
    return true;
  }
}
