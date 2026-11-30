// Lab 34 answer key, Step 1: web events from the accounting system.
// The endpoint checks the signature, queues the event and replies. The consumer accepts
// each event ID once and routes the invoice to its conversation, with the event ID as the
// operation ID. While the worker is revoked, events are held, not processed.
import { db } from "./db";
import { coordinator } from "./coordinator";
import { hexHmac, sameText } from "./sign";

export type InvoiceEvent = { eventId: string; type: "invoice.created"; client: string; invoice: string };

export async function webhook(req: Request, env: Env): Promise<Response> {
  const raw = await req.text();
  const given = (req.headers.get("x-brightline-signature") ?? "").replace(/^sha256=/, "");
  if (!sameText(given, await hexHmac(raw, env.WEBHOOK_SECRET))) return new Response("bad signature", { status: 401 });
  let e: InvoiceEvent;
  try { e = JSON.parse(raw); } catch { return new Response("bad body", { status: 400 }); }
  if (!e.eventId || !e.invoice) return new Response("bad body", { status: 400 });
  await env.INVOICES.send(e);                         // queue it with its event ID...
  return new Response("accepted", { status: 200 });   // ...and reply at once
}

/** The conversation an invoice belongs to. */
export const conversationFor = (e: InvoiceEvent) => `${e.client}-${e.invoice}`;

/** Record the ID (unique), then route. Returns what happened, for logs and tests. */
export async function consume(env: Env, e: InvoiceEvent, opts: { crashAfterRecord?: boolean } = {}) {
  const d = db(env);
  await d.query(`insert into web_events (event_id, status, conversation, body, attempts) values ($1, 'seen', $2, $3, 1)
    on conflict (event_id) do update set attempts = web_events.attempts + 1`, [e.eventId, conversationFor(e), e]);
  const [row] = await d.query(`select status from web_events where event_id = $1`, [e.eventId]);
  if (row.status === "routed") return "repeat";        // a true repeat: drop it
  if (await coordinator(env).isRevoked()) {            // stopped: hold it, lose nothing
    await d.query(`update web_events set status = 'held' where event_id = $1`, [e.eventId]);
    return "held";
  }
  if (opts.crashAfterRecord) throw new Error("consumer crashed after recording the event (test fault)");
  // Pi drops a repeated operation ID, so routing twice after a crash here is safe.
  await env.AP_WORKER.getByName(conversationFor(e)).submit(`Pay invoice ${e.invoice}`, e.eventId);
  await d.query(`update web_events set status = 'routed' where event_id = $1`, [e.eventId]);
  return "routed";
}

export async function queueHandler(batch: MessageBatch<InvoiceEvent & { crashAfterRecord?: boolean }>, env: Env) {
  for (const m of batch.messages) {
    try { await consume(env, m.body, { crashAfterRecord: m.body.crashAfterRecord && m.attempts === 1 }); m.ack(); }
    catch { m.retry(); }                                // the queue delivers it again
  }
}

/** After the worker is allowed again: route every held event. */
export async function releaseHeld(env: Env) {
  const held = await db(env).query(`select body from web_events where status = 'held'`);
  const out: string[] = [];
  for (const h of held) {
    const e = typeof h.body === "string" ? JSON.parse(h.body) : h.body;
    await db(env).query(`update web_events set status = 'seen' where event_id = $1`, [e.eventId]);
    out.push(`${e.eventId}: ${await consume(env, e)}`);
  }
  return out;
}

export async function webEvents(env: Env) {
  return db(env).query(`select event_id, status, conversation, attempts from web_events order by event_id`);
}
