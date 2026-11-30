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
}

export function db(env: { DATABASE_URL?: string; RECORDS: DurableObjectNamespace<Records> }): Db {
  if (env.DATABASE_URL) {
    const sql = neon(env.DATABASE_URL);
    return { query: (q, p = []) => sql.query(q, p as any[]) as any };
  }
  const stub = env.RECORDS.getByName("records");
  return { query: (q, p = []) => stub.query(q, p) as any };
}

/** The local stand-in for Postgres, used when DATABASE_URL is not set. */
export class Records extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)`);
    for (const [name, sql] of MIGRATIONS) {
      if (ctx.storage.sql.exec(`SELECT 1 FROM _migrations WHERE name = ?`, name).toArray().length) continue;
      for (const stmt of toSqlite(sql).split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) ctx.storage.sql.exec(stmt);
      ctx.storage.sql.exec(`INSERT INTO _migrations VALUES (?)`, name);
    }
  }
  query(sql: string, params: unknown[] = []): any[] {
    const values = params.map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : typeof v === "boolean" ? Number(v) : v));
    return this.ctx.storage.sql.exec(toSqlite(sql), ...values).toArray();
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
