// Lab 33 answer key, Step 6: pending approvals, signed single-use links, and the checks.
import { defineSignal } from "@earendil-works/pi-durable";
import { bool, obj, str } from "@earendil-works/pi-schema";

export const Approval = defineSignal({
  name: "app.approval", version: 1,
  schema: obj({ approved: bool(), by: str(), reason: str() }),
});

export type Token = { conversation: string; taskId: string; reviewer: string; exp: number; tokenId: string };

const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const key = (secret: string) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function signToken(t: Token, secret: string): Promise<string> {
  const body = b64(enc.encode(JSON.stringify(t)));
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(body));
  return `${body}.${b64(sig)}`;
}

/** Checks the signature and the expiry. Returns the token, or null. */
export async function verifyToken(token: string, secret: string, now = Date.now()): Promise<Token | null> {
  const [body, sig] = String(token).split(".");
  if (!body || !sig) return null;
  const ok = await crypto.subtle.verify("HMAC", await key(secret), unb64(sig), enc.encode(body));
  if (!ok) return null;
  const t = JSON.parse(new TextDecoder().decode(unb64(body))) as Token;
  return t.exp > now ? t : null;
}

/** The conversation's own table of pending approvals and used links. */
export class ApprovalTable {
  constructor(private sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS approvals (task_id TEXT PRIMARY KEY, invoice TEXT, amount TEXT, reviewer TEXT, link TEXT, status TEXT)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS used_tokens (token_id TEXT PRIMARY KEY)`);
  }
  /** Replay-safe: recording the same task twice writes the same row. */
  record(taskId: string, a: { invoice: string; amount: string; reviewer: string; link: string }) {
    this.sql.exec(`INSERT OR IGNORE INTO approvals VALUES (?, ?, ?, ?, ?, 'waiting')`, taskId, a.invoice, a.amount, a.reviewer, a.link);
  }
  close(taskId: string, status: string) { this.sql.exec(`UPDATE approvals SET status = ? WHERE task_id = ?`, status, taskId); }
  /** Marks a link used, in one step. False if it was used before. */
  claim(tokenId: string): boolean {
    if (this.sql.exec(`SELECT 1 FROM used_tokens WHERE token_id = ?`, tokenId).toArray().length) return false;
    this.sql.exec(`INSERT INTO used_tokens VALUES (?)`, tokenId);
    return true;
  }
  list() { return this.sql.exec(`SELECT task_id AS taskId, invoice, amount, reviewer, link, status FROM approvals`).toArray(); }
}
