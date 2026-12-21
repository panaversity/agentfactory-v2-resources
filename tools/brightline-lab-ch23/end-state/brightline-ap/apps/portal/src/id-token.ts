// The ID token check (Lab 23, Task 10a). The sign-in server signs an ID token that says who signed in and
// for which company. The portal takes the person and the company from it, and from nothing else: never
// from the request, and never from the access token, which is meant for the connector.
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from "jose";
import type { Send } from "./sign-in.ts";

export type Person = { person: string; email: string; name: string; company: string };

/** Verifies the ID token's signature against the sign-in server's published keys, its issuer, its audience
 *  (the portal's client id) and its expiry. Throws on any failure. */
export async function verifyIdToken(idToken: unknown, o: { issuer: string; clientId: string; send: Send; now?: Date }): Promise<Person> {
  if (typeof idToken !== "string" || !idToken) throw new Error("the sign-in server returned no ID token");
  const res = await o.send(new Request(`${o.issuer}/jwks`, { headers: { Accept: "application/json" } }));
  if (!res.ok) throw new Error(`the sign-in server's keys could not be read: ${res.status}`);
  const keys = createLocalJWKSet((await res.json()) as JSONWebKeySet);
  const { payload } = await jwtVerify(idToken, keys, { issuer: o.issuer, audience: o.clientId, currentDate: o.now });
  const { sub, email, name, tenant } = payload as { sub?: string; email?: string; name?: string; tenant?: string };
  if (!sub || !email || !tenant) throw new Error("the ID token names no person, email or company");
  return { person: sub, email: email.toLowerCase(), name: name ?? email, company: tenant };
}
