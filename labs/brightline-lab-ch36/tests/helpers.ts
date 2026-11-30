// Test helpers. The lab ships this file: use them in your failure tests.
import { env, runDurableObjectAlarm, evictDurableObject, evictAllDurableObjects } from "cloudflare:test";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A fresh stub for a conversation. After a crash, an old stub stays broken. */
export const conversation = (id: string): any => env.AP_WORKER.getByName(id);
export const ledger = (): any => env.LEDGER.getByName("ledger");

/** The crash helper: the next post_invoice aborts its object right after the ledger call. */
export const armCrash = () => ledger().armCrash();

/** The restart helpers: one conversation's object, or every object in the runtime. */
export const restart = (id: string) => evictDurableObject(conversation(id));
export const restartAll = () => evictAllDurableObjects();

/** The test clock: move one conversation's clock forward, then let its alarm run. */
export const advance = (id: string, ms: number) => conversation(id).advance(ms);
export const DAY = 24 * 3600_000;

/** Posts in the ledger for one invoice. Ask the ledger, never the worker. */
export async function postsFor(invoice: string) {
  const r = await ledger().report();
  return r.posts.filter((p: any) => p.invoice === invoice);
}

/** Wait until a conversation has a pending approval, and return it. */
export async function untilWaiting(id: string) {
  for (let i = 0; i < 60; i++) {
    const s = await conversation(id).status();
    const a = s.approvals.find((x: any) => x.status === "waiting");
    if (a) return a;
    await sleep(50);
  }
  throw new Error(`${id} never asked for approval`);
}

/** Wait for an operation to finish, waking the object through its alarm if it crashed. */
export async function finish(id: string, operationId: string) {
  for (let i = 0; i < 10; i++) {
    try { return await conversation(id).wait(operationId); }
    catch { await runDurableObjectAlarm(conversation(id)).catch(() => {}); await sleep(100); }
  }
  throw new Error(`${operationId} did not finish`);
}

/** Answer through the endpoint, as a reviewer clicking the link would. */
export async function answer(link: string, approved: boolean, reason = "") {
  const url = new URL(link);
  const res = await env.AP_WORKER.getByName(conversationOf(url.searchParams.get("token")!)).approve(url.searchParams.get("token")!, approved, reason);
  return res;
}
export function conversationOf(token: string): string {
  return JSON.parse(atob(token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"))).conversation;
}
