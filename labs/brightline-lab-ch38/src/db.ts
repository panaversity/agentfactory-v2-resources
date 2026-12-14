// The worker's record. The lab ships this file.
//
// With DATABASE_URL set (your Neon connection string, as a secret), queries go to Neon.
// Without it, as in every test, they go to a local stand-in: one Durable Object with SQLite.
// Write SQL that both accept: $1-style parameters, jsonb for lists, current_timestamp.
import { DurableObject } from "cloudflare:workers";
import { neon } from "@neondatabase/serverless";
import { MIGRATIONS } from "./migrations";

export interface Db {
  query<T = any>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Lab 38: several statements in one transaction. All of them are saved, or none. */
  transaction(steps: { sql: string; params?: unknown[] }[]): Promise<void>;
}

/** The database, as the worker (no role), or as a narrower role such as "dreaming" (Lab 36).
 *  On Neon, a role is its own connection string, DATABASE_URL_DREAMING, signed in as that Postgres role.
 *  On the local stand-in, the role's grants (from your GRANT statements) are checked on every query. */
export function db(env: { DATABASE_URL?: string; RECORDS: DurableObjectNamespace<Records> } & Record<string, any>, role?: string): Db {
  const url = role ? env[`DATABASE_URL_${role.toUpperCase()}`] : env.DATABASE_URL;
  if (url) {
    const sql = neon(url);
    return {
      query: (q, p = []) => sql.query(q, p as any[]) as any,
      transaction: async (steps) => { await sql.transaction(steps.map((st) => sql.query(st.sql, (st.params ?? []) as any[]))); },
    };
  }
  if (role && env.DATABASE_URL) throw new Error(`set DATABASE_URL_${role.toUpperCase()} for the ${role} role`);
  const stub = env.RECORDS.getByName("records");
  if (!role) return {
    query: (q, p = []) => stub.query(q, p) as any,
    transaction: async (steps) => { const r = await stub.transaction(steps); if (r.error) throw new Error(r.error); },
  };
  // A refusal comes back as a value and is thrown here, on the caller's side: an error thrown
  // inside a Durable Object call is also reported by the test runner as an unhandled rejection.
  return {
    query: async (q, p = []) => { const r = await stub.queryAs(q, p, role); if (r.denied) throw new Error(r.denied); return r.rows as any; },
    transaction: async () => { throw new Error(`the ${role} role may not run a transaction`); },
  };
}

/** The local stand-in for Postgres, used when DATABASE_URL is not set. */
export class Records extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)`);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS _grants (role TEXT, tbl TEXT, privilege TEXT, PRIMARY KEY (role, tbl, privilege))`);
    for (const [name, sql] of MIGRATIONS) {
      if (ctx.storage.sql.exec(`SELECT 1 FROM _migrations WHERE name = ?`, name).toArray().length) continue;
      for (const stmt of toSqlite(sql).split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) this.migrate(stmt);
      ctx.storage.sql.exec(`INSERT INTO _migrations VALUES (?)`, name);
    }
  }
  /** Postgres roles on the stand-in: CREATE ROLE is noted, GRANT is stored, REVOKE removes. */
  private migrate(stmt: string) {
    if (/^create\s+role\b/i.test(stmt)) return;
    const g = /^(grant|revoke)\s+([\w\s,]+?)\s+on\s+(?:table\s+)?([\w\s,]+?)\s+(?:to|from)\s+(\w+)$/i.exec(stmt.replace(/;$/, ""));
    if (!g) { this.ctx.storage.sql.exec(stmt); return; }
    for (const priv of g[2].split(",").map((s) => s.trim().toLowerCase()))
      for (const tbl of g[3].split(",").map((s) => s.trim().toLowerCase()))
        if (g[1].toLowerCase() === "grant") this.ctx.storage.sql.exec(`INSERT OR IGNORE INTO _grants VALUES (?, ?, ?)`, g[4].toLowerCase(), tbl, priv);
        else this.ctx.storage.sql.exec(`DELETE FROM _grants WHERE role = ? AND tbl = ? AND privilege = ?`, g[4].toLowerCase(), tbl, priv);
  }
  query(sql: string, params: unknown[] = []): any[] {
    const values = params.map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : typeof v === "boolean" ? Number(v) : v));
    return this.ctx.storage.sql.exec(toSqlite(sql), ...values).toArray();
  }
  /** Several statements, all or nothing. A failure comes back as a value, for the same reason as queryAs. */
  transaction(steps: { sql: string; params?: unknown[] }[]): { error?: string } {
    try { this.ctx.storage.transactionSync(() => { for (const st of steps) this.query(st.sql, st.params ?? []); }); return {}; }
    catch (e) { return { error: (e as Error).message }; }
  }
  /** A query as a narrower role: refused with the same message Postgres gives, "permission denied for table x". */
  queryAs(sql: string, params: unknown[], role: string): { rows?: any[]; denied?: string } {
    try { this.check(sql, role.toLowerCase()); } catch (e) { return { denied: (e as Error).message }; }
    return { rows: this.query(sql, params) };
  }

  private check(sql: string, role: string) {
    const s = sql.replace(/--[^\n]*/g, " ").toLowerCase();
    const verb = (/^\s*(select|insert|update|delete|with)\b/.exec(s)?.[1] ?? "other");
    if (verb === "other") throw new Error(`permission denied: role ${role} may not run this statement`);
    const need: [string, string][] = [];
    const target = verb === "insert" ? /insert\s+into\s+(\w+)/.exec(s)?.[1] : verb === "update" ? /update\s+(\w+)/.exec(s)?.[1]
      : verb === "delete" ? /delete\s+from\s+(\w+)/.exec(s)?.[1] : undefined;
    if (target) need.push([target, verb]);
    for (const m of s.matchAll(/\b(?:from|join)\s+(\w+)/g)) if (m[1] !== target || verb === "select") need.push([m[1], "select"]);
    for (const [tbl, priv] of need)
      if (!this.ctx.storage.sql.exec(`SELECT 1 FROM _grants WHERE role = ? AND tbl = ? AND privilege = ?`, role, tbl, priv).toArray().length)
        throw new Error(`permission denied for table ${tbl}`);
  }
}

function toSqlite(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, "")
    .replace(/\$(\d+)/g, "?$1")            // $1 becomes ?1, so a parameter may appear twice
    .replace(/::text\b/gi, "")                // Postgres casts that SQLite does not need
    .replace(/\bnow\(\)/gi, "current_timestamp")
    .replace(/\btimestamptz\b/gi, "text")
    .replace(/\bjsonb\b/gi, "text")
    .replace(/\bbigserial\b/gi, "integer");
}
