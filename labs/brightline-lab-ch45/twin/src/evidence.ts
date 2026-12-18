// Lab 43: signed evidence from a person's phone, checked the same way by the gate (src/devices/gate.ts) and the twin.
// A signed thing is { by, payload, signature }: payload is JSON text, and signature is the person's Ed25519
// signature of payload's UTF-8 bytes, base64url without padding (scripts/phone.mjs makes them). This file only
// verifies: nothing in the worker or the twin holds a key that could sign.
import { z } from "zod";

export const Signed = z.object({ by: z.string().min(1), payload: z.string().min(2), signature: z.string().min(1) });
export type Signed = z.infer<typeof Signed>;

const time = z.iso.datetime({ offset: true });
/** What a person approves: exactly the request they were shown, its revision and expiry (43.3). */
export const ApprovalBody = z.object({
  type: z.literal("approval"), by: z.string(), request_id: z.string(), kind: z.string(), args: z.record(z.string(), z.unknown()),
  revision: z.number().int(), expires_at: time, nonce: z.string().min(16),
}).strict();
/** A resume after a stop: this device, this action, a fresh random value and a short expiry (43.3). */
export const ResumeBody = z.object({
  type: z.literal("resume"), by: z.string(), device: z.string(), action: z.literal("clear_stop"), nonce: z.string().min(16),
  issued_at: time, expires_at: time,
}).strict();

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/**
 * Check a signed thing against the signer's public key (base64 SubjectPublicKeyInfo). Returns the parsed body, or
 * why not. The signature is checked before the body is read, and the body must name the same person as `by`.
 */
export async function verify<T extends z.ZodTypeAny>(input: unknown, publicKey: string | null | undefined, body: T):
  Promise<{ ok: true; signed: Signed; body: z.infer<T> } | { ok: false; reason: string }> {
  const s = Signed.safeParse(input);
  if (!s.success) return { ok: false, reason: "not signed evidence: a message in the chat, or anything unsigned, approves nothing" };
  if (!publicKey) return { ok: false, reason: `${s.data.by} has no key enrolled here` };
  let good = false;
  try {
    const key = await crypto.subtle.importKey("spki", bytes(publicKey), { name: "Ed25519" }, false, ["verify"]);
    good = await crypto.subtle.verify({ name: "Ed25519" }, key, bytes(s.data.signature), new TextEncoder().encode(s.data.payload));
  } catch { good = false; }
  if (!good) return { ok: false, reason: `the signature is not ${s.data.by}'s` };
  let parsed: unknown;
  try { parsed = JSON.parse(s.data.payload); } catch { return { ok: false, reason: "the signed payload is not JSON" }; }
  const b = body.safeParse(parsed);
  if (!b.success) return { ok: false, reason: `the signed payload is not what it should be: ${b.error.issues[0]?.message}` };
  if ((b.data as any).by !== s.data.by) return { ok: false, reason: `signed by ${s.data.by} but names ${(b.data as any).by}` };
  return { ok: true, signed: s.data, body: b.data };
}

/** A resume lives at most this long, from the time it was signed to its expiry (43.3: a 2-minute expiry). */
export const RESUME_MAX_LIFE_MS = 120_000;
