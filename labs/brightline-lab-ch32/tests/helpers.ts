// Test helpers. The lab ships this file: use them in your failure tests.
import { env, runDurableObjectAlarm, evictDurableObject } from "cloudflare:test";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Fresh stubs. After a crash, an old stub stays broken, so always take a new one. */
export const worker = (id: string): any => env.AP_WORKER.getByName(id);
export const sdk = (id: string): any => env.SDK_WORKER.getByName(id);
export const ledger = (): any => env.LEDGER.getByName("ledger");

/** The crash helper: the next post aborts its object right after the ledger call. */
export const armCrash = () => ledger().armCrash();

/** The restart helper: the runtime drops the object from memory, as a restart would. */
export const restart = (stub: any) => evictDurableObject(stub);

/** Posts in the ledger for one invoice. Ask the ledger, never the worker. */
export async function postsFor(invoice: string) {
  return (await ledger().report()).posts.filter((p: any) => p.invoice === invoice);
}

/** Wait until a Pi conversation is parked on an approval, and return it ({ taskId, ... }). */
export async function untilParked(id: string) {
  for (let i = 0; i < 50; i++) {
    const s = await worker(id).status();
    if (s.approvals?.length) return s.approvals[0];
    await sleep(50);
  }
  throw new Error(`${id} never asked for approval`);
}

/** Wait for a Pi operation to finish, waking the object through its alarm if it crashed. */
export async function finish(id: string, operationId: string) {
  for (let i = 0; i < 10; i++) {
    try { return await worker(id).wait(operationId); }
    catch { await runDurableObjectAlarm(worker(id)).catch(() => {}); await sleep(100); }
  }
  throw new Error(`${operationId} did not finish`);
}

/** Run an object's alarm now, as the platform would after a crash. */
export const wake = (stub: any) => runDurableObjectAlarm(stub).catch(() => {});
