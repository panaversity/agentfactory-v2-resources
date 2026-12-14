// npm run event -- INV-2104                 the fake accounting system sends a signed "invoice.created"
// npm run event -- INV-2104 evt-7           with a chosen event ID (send it again to see a repeat)
// npm run event -- INV-2104 evt-7 --bad     with a wrong signature
import { createHmac } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { BASE } from "./lab.mjs";

const [invoice, eventId = `evt-${Date.now().toString(36)}`, bad] = process.argv.slice(2);
if (!invoice) { console.error("usage: npm run event -- INV-2104 [eventId] [--bad]"); process.exit(1); }
const vars = existsSync(".dev.vars") ? readFileSync(".dev.vars", "utf8") : "";
const secret = process.env.WEBHOOK_SECRET ?? /WEBHOOK_SECRET=(.*)/.exec(vars)?.[1]?.trim();
if (!secret) { console.error("Set WEBHOOK_SECRET in .dev.vars (or the environment)."); process.exit(1); }
const body = JSON.stringify({ eventId, type: "invoice.created", client: "acme", invoice });
const sig = createHmac("sha256", bad === "--bad" ? "wrong-secret" : secret).update(body).digest("hex");
const res = await fetch(`${BASE}/events`, { method: "POST", body, headers: { "x-brightline-signature": `sha256=${sig}` } });
console.log(res.status, await res.text(), `(event ${eventId}, conversation acme-${invoice})`);
