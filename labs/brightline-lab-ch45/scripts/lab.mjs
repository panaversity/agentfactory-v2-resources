// Shared by the lab's scripts. LAB_URL is your worker: `npm run dev` locally, or your deployed URL.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";

export const BASE = (process.env.LAB_URL ?? "http://localhost:8787").replace(/\/$/, "");
const LIST = ".lab/conversations.txt";

export async function call(path, body) {
  const res = await fetch(BASE + path, body === undefined ? {} : {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { status: res.status, text }; }
}

/** Remember each conversation this machine started, so `npm run advance` can find them. */
export function remember(id) {
  mkdirSync(".lab", { recursive: true });
  appendFileSync(LIST, id + "\n");
}
export function remembered() {
  return existsSync(LIST) ? [...new Set(readFileSync(LIST, "utf8").split("\n").filter(Boolean))] : [];
}

/** "3d", "12h", "30m" or plain milliseconds. */
export function parseDuration(s) {
  const m = /^(\d+(?:\.\d+)?)(d|h|m|s)?$/.exec(String(s ?? "").trim());
  if (!m) throw new Error(`not a duration: ${s} (use 3d, 12h, 30m or milliseconds)`);
  const unit = { d: 86_400_000, h: 3_600_000, m: 60_000, s: 1_000 }[m[2] ?? ""] ?? 1;
  return Math.round(Number(m[1]) * unit);
}

/** Lab 35: sign in as a user of the lab, with the secret in .dev.vars (the stand-in for a sign-in page). */
export async function signedIn(user) {
  const { createHmac } = await import("node:crypto");
  const { readFileSync, existsSync } = await import("node:fs");
  const vars = existsSync(".dev.vars") ? readFileSync(".dev.vars", "utf8") : "";
  const secret = process.env.APPROVAL_SECRET ?? /APPROVAL_SECRET=(.*)/.exec(vars)?.[1]?.trim();
  if (!secret) throw new Error("Set APPROVAL_SECRET in .dev.vars");
  const b64 = (s) => Buffer.from(s).toString("base64url");
  const body = b64(JSON.stringify({ kind: "session", user, exp: Date.now() + 3_600_000 }));
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}
export async function callAs(user, path, body) {
  const headers = { authorization: `Bearer ${await signedIn(user)}`, "content-type": "application/json" };
  const res = await fetch(BASE + path, body === undefined ? { headers } : { method: "POST", headers, body: JSON.stringify(body) });
  return res.json();
}
