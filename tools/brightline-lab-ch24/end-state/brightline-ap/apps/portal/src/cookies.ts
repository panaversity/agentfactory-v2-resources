// The portal's two cookies, each signed so the browser cannot change it, and each set HttpOnly, Secure and
// SameSite=Lax by the security helper (23.12).
//   portal_signin   state and the PKCE verifier, from /sign-in until /callback (10 minutes)
//   portal_session  who is signed in, for which company, and their form token (8 hours)
// The portal has no table of sign-ins, so the cookie carries them. Its signing key is made from the
// portal's client secret, a Worker secret, and never leaves the server.
import { base64url, sameString } from "./sign-in.ts";

export const SIGNIN_COOKIE = "portal_signin";
export const SESSION_COOKIE = "portal_session";
export const SESSION_SECONDS = 8 * 60 * 60;

/** Who is signed in. Every route takes the person and the company from here, never from the request (23.11). */
export type SignedIn = { person: string; email: string; name: string; company: string; form: string; exp: number };

const encoder = new TextEncoder();

async function hmac(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(`portal-cookie-v1:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(text))));
}

/** A value and its signature, as one cookie value. */
export async function seal(value: unknown, secret: string): Promise<string> {
  const body = base64url(encoder.encode(JSON.stringify(value)));
  return `${body}.${await hmac(secret, body)}`;
}

/** The value, or undefined when the signature is not this server's. */
export async function unseal<T>(cookie: string | undefined, secret: string): Promise<T | undefined> {
  const [body, signature] = (cookie ?? "").split(".");
  if (!body || !signature || !sameString(signature, await hmac(secret, body))) return undefined;
  try {
    const bytes = Uint8Array.from(atob(body.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch { return undefined; }
}

export function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.get("Cookie") ?? "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return undefined;
}

/** The signed-in person, or undefined: no cookie, a changed cookie, or one past its time. */
export async function signedIn(request: Request, secret: string | undefined, now: Date): Promise<SignedIn | undefined> {
  if (!secret) return undefined;
  const s = await unseal<SignedIn>(readCookie(request, SESSION_COOKIE), secret);
  return s && s.exp > now.getTime() / 1000 ? s : undefined;
}
