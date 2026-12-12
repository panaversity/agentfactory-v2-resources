// Lab 38, Task 7: the handoff contract between two workers in one company (38.3).
// A model may ask for a handoff through a tool; only code sends one, and only the receiver's own rules decide what it does.
import { z } from "zod";
import { db } from "../db";
import { CLIENTS } from "../contract";

export const MAX_HOPS = 3;
export const Handoff = z.object({
  id: z.string().min(1),                          // also the idempotency key
  from: z.string().min(1),
  to: z.literal("brightline-collections"),
  tenantId: z.string().min(1),                    // set by the sender's trusted code, never by a model
  kind: z.literal("collect_overdue"),
  subject: z.string().min(1),
  customer: z.string().min(1),
  amount: z.string().regex(/^\d+\.\d{2}$/),
  dueDate: z.string().date(),
  deadline: z.string().datetime(),
  hops: z.number().int().min(1),
  traceparent: z.string().regex(/^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/), // joins both workers' traces
}).strict();
export type Handoff = z.infer<typeof Handoff>;
export type Outcome = "accepted" | "duplicate" | "dead-letter";

/** The collections worker's door for handoffs. Records the id before acting, so a second delivery changes nothing. */
export async function receive(env: Env, raw: unknown): Promise<Outcome> {
  const p = Handoff.safeParse(raw);
  if (!p.success) return "dead-letter";                        // not a handoff we can read: a person looks at it
  const h = p.data;
  if (h.hops > MAX_HOPS) return "dead-letter";                 // passed around too often: stop the loop
  if (!CLIENTS.some((c) => c.id === h.tenantId)) return "dead-letter"; // a tenant this worker does not serve
  // The recorded row is the collections worker's work item: it collects from 'accepted' rows and marks them done,
  // so a delivery that times out after this insert loses nothing, and the retry finds the id and changes nothing.
  const rows = await db(env).query(`insert into handoffs (id, tenant_id, kind, subject, status) values ($1, $2, $3, $4, 'accepted')
    on conflict (id) do nothing returning id`, [h.id, h.tenantId, h.kind, h.subject]);
  return rows.length ? "accepted" : "duplicate";
}

/** The queue consumer. Delivery is at least once; receive() makes a repeat harmless. */
export async function handoffQueue(batch: MessageBatch<unknown>, env: Env) {
  for (const m of batch.messages) {
    try {
      if ((await receive(env, m.body)) === "dead-letter") await env.HANDOFFS_DLQ.send(m.body); // named owner: Ana Morales
      m.ack();
    } catch { m.retry(); }                                     // after 3 tries the queue moves it to the dead-letter queue
  }
}
