// Signed tokens: a base64url JSON body, a dot, and an HMAC-SHA256 signature of the body.
const enc = new TextEncoder();
export const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const key = (secret: string) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function sign(body: object, secret: string) {
  const b = b64url(enc.encode(JSON.stringify(body)));
  return `${b}.${b64url(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(b)))}`;
}
export async function unsign<T>(token: string, secret: string): Promise<T | null> {
  const [b, s] = String(token).split(".");
  if (!b || !s) return null;
  if (!(await crypto.subtle.verify("HMAC", await key(secret), unb64(s), enc.encode(b)))) return null;
  return JSON.parse(new TextDecoder().decode(unb64(b))) as T;
}
/** The accounting system's web event signature: hex HMAC-SHA256 of the raw body. */
export async function hexHmac(body: string, secret: string) {
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(body));
  return [...new Uint8Array(sig)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
