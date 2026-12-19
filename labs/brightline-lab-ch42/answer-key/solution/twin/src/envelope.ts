// The envelope of 42.1: every message, both ways, has this shape, and the twin checks it before it reads anything else.
// There is no device, site or company field: the twin knows all three from the key. One schema, here.
import { z } from "zod";

const IDENTITY = /^(device|device_id|site|site_id|company|company_id|org|org_id|tenant|tenant_id)$/i;

function identityKeys(v: unknown, path = ""): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => identityKeys(x, `${path}[${i}]`));
  if (v && typeof v === "object")
    return Object.entries(v).flatMap(([k, x]) => [...(IDENTITY.test(k) ? [`${path}${k}`] : []), ...identityKeys(x, `${path}${k}.`)]);
  return [];
}

export const Envelope = z
  .object({
    type: z.string().min(1),
    seq: z.number().int().positive(),
    taken_at: z.iso.datetime({ offset: true }),
    mono_ms: z.number().int().nonnegative(),
    body: z.record(z.string(), z.unknown()),
  })
  .strict()
  .superRefine((m, ctx) => {
    const who = identityKeys(m.body);
    if (who.length)
      ctx.addIssue({ code: "custom", message: `the body says who is talking (${who.join(", ")}): refused, the twin knows the device from its key` });
  });
export type Envelope = z.infer<typeof Envelope>;

const State = z.object({ door: z.enum(["open", "shut"]), compressor: z.string(), fan: z.string(), stop: z.enum(["clear", "latched"]) });
export const ReadingBody = State.extend({ temp_c: z.number() }).strict();
export const StateBody = State.strict();
export const HelloBody = z.object({ signature: z.string().min(1) }).strict();
export const BacklogBody = z.object({ readings: z.array(Envelope) }).strict();

/** The device's message types. Anything else is refused and logged, never guessed at. */
export const DEVICE_TYPES = ["hello", "reading", "state", "backlog"] as const;

/** One line saying what is wrong, for the audit. */
export function problem(e: z.ZodError): string {
  return e.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; ");
}

/** The heartbeat: a fixed text, so the runtime can answer it without waking the twin. */
export const PING = '{"type":"ping"}';
export const PONG = '{"type":"pong"}';
