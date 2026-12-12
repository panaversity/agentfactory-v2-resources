// Lab 35 test helpers. The lab ships this file.
import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { signIn } from "../src/platform";
import { sleep } from "./helpers";

export const USERS = { acme: "sam@acme.example", acmeManager: "ana@acme.example", lahore: "ayesha@lahorefoods.example", admin: "ops@brightline.example" };
export const sql = (q: string, p: unknown[] = []) => (env.RECORDS.getByName("records") as any).query(q, p);

/** Call the Worker as a signed-in user (or as nobody). */
export async function as(user: string | null, path: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (user) headers.authorization = `Bearer ${await signIn(env, user)}`;
  const init: RequestInit = body === undefined ? { headers } : { method: "POST", headers, body: JSON.stringify(body) };
  const res = await (exports as any).default.fetch(new Request(`http://localhost${path}`, init));
  return { status: res.status, body: await res.json().catch(() => null) };
}

/** Create a worker for a tenant through the control plane, signed in as that tenant's manager. */
export async function createWorker(user: string, id: string, contractId: string) {
  return as(user, "/platform/workers", { id, contractId });
}

/** The decisions recorded for an action, newest first. */
export const decisions = (action: string) => sql(`select * from decisions where action = $1 order by at desc`, [action]);

/** Wait for an assignment's conversation to finish its first operation. */
export async function finishAssignment(a: { conversation: string; id: string }) {
  for (let i = 0; i < 10; i++) {
    try { return await (env.AP_WORKER.getByName(a.conversation) as any).wait(a.id); } catch { await sleep(100); }
  }
  throw new Error(`${a.id} did not finish`);
}
