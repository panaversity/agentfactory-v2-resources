// The site twin's Worker (Lab 42, Task 2, from 42.1 and 42.2).
// One route, /link: the device's WebSocket. The Worker finds who the device is from the key it names, enrolled
// beforehand with its public key, and hands the link to that site's twin, named from the enrollment. The twin then
// makes the device prove it holds the key. Nothing the device sends in a message decides where it goes.
import { z } from "zod";
export { SiteTwin } from "./site";

const Enrollment = z.object({
  orgId: z.string().regex(/^[a-z0-9-]+$/),
  siteId: z.string().regex(/^[a-z0-9-]+$/),
  deviceId: z.string().regex(/^[a-z0-9-]+$/),
  publicKey: z.string().min(1), // base64 SubjectPublicKeyInfo, Ed25519
});

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/link") return new Response("not found", { status: 404 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("the link is a WebSocket", { status: 426 });
    const key = url.searchParams.get("key") ?? "";
    if (!/^[0-9a-f]{64}$/.test(key)) return new Response("no device key named", { status: 401 });
    const found = Enrollment.safeParse(await env.ENROLLMENT.get(`key:${key}`, "json"));
    if (!found.success) return new Response("this key is not enrolled", { status: 403 });
    const device = found.data;
    // The key id must be the enrolled key's own: the SHA-256 of its 32-byte public key.
    const spki = Uint8Array.from(atob(device.publicKey), (c) => c.charCodeAt(0));
    if (hex(await crypto.subtle.digest("SHA-256", spki.slice(12))) !== key) return new Response("enrollment does not match the key", { status: 403 });
    // THE NAME: from the verified enrollment, never from a message.
    const name = `org:${device.orgId}:site:${device.siteId}`;
    const twin = env.SITE.get(env.SITE.idFromName(name));
    // A new request with only what the twin needs: nothing the device sent is passed on but the upgrade.
    return twin.fetch("https://twin.internal/link", {
      headers: { Upgrade: "websocket", "x-twin-name": name, "x-twin-device": device.deviceId, "x-twin-key": device.publicKey },
    });
  },
};
