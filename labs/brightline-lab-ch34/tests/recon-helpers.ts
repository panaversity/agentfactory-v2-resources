// Lab 34 test helpers. The lab ships this file, next to tests/helpers.ts from Lab 33.
import { env, introspectWorkflowInstance, introspectWorkflow } from "cloudflare:test";
import { conversation, sleep } from "./helpers";

export { introspectWorkflowInstance, introspectWorkflow };
export const coordinator = (): any => env.COORDINATOR.getByName("coordinator-brightline-ap");
export const records = (): any => env.RECORDS.getByName("records");
export const sql = (q: string, p: unknown[] = []) => records().query(q, p);

/** Start a reconciliation directly. A run suffix (such as "t3") keeps tests apart, like a run number. */
export async function startRecon(client: string, month: string, run = "", extra: Record<string, unknown> = {}) {
  const processId = `recon-${client}-${month}${run ? "-" + run : ""}`;
  await sql(`insert into processes (process_id, client, month, worker_id, definition, status)
    values ($1, $2, $3, 'brightline-ap', 'reconcile@34.1', 'started') on conflict (process_id) do nothing`, [processId, client, month]);
  await env.RECONCILE.create({ id: processId, params: { client, month, processId, ...extra } as any });
  return processId;
}

/** How many times a step's code really ran. */
export async function runs(processId: string, step: string) {
  const [r] = await sql(`select n from step_runs where key = ?`, [`${processId}:${step}`]);
  return Number(r?.n ?? 0);
}

/** The review link the Workflow recorded, from its process events. */
export async function reviewLink(processId: string) {
  for (let i = 0; i < 100; i++) {
    const [e] = await sql(`select body from process_events where event_id = ?`, [`${processId}:review_requested`]);
    if (e) return JSON.parse(e.body).link as string;
    await sleep(50);
  }
  throw new Error(`${processId} never asked for review`);
}

/** A reviewer clicking the link: the /review endpoint, through the Worker's fetch. */
export async function review(link: string, approved: boolean, reason = "") {
  const { exports } = await import("cloudflare:workers") as any;
  const res = await exports.default.fetch(new Request(link, { method: "POST", body: JSON.stringify({ approved, reason }) }));
  return res.json();
}

/** Sign a web event as the accounting system does. */
export async function signed(body: object, secret = env.WEBHOOK_SECRET) {
  const raw = JSON.stringify(body);
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(raw)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  return new Request("http://localhost/events", { method: "POST", body: raw, headers: { "x-brightline-signature": `sha256=${sig}` } });
}

export { conversation };
