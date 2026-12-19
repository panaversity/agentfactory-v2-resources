// npm run prove -- <assignmentId> <correlationId> <conversation> <tenant> <worker> "string one|string two|string three"
// Searches every store on its own, never the delete script's log. Exits 1 if anything is found.
import { callAs } from "./lab.mjs";

const [assignmentId, correlationId, conversation, tenantId, workerId, strings = ""] = process.argv.slice(2);
if (!workerId) { console.error('usage: npm run prove -- <assignmentId> <correlationId> <conversation> <tenant> <worker> "a|b|c"'); process.exit(1); }
const ids = encodeURIComponent(JSON.stringify({ assignmentId, correlationId, conversation, tenantId, workerId }));
const r = await callAs("ops@brightline.example", `/admin/prove?ids=${ids}&strings=${encodeURIComponent(strings)}`);
console.log(JSON.stringify(r, null, 1));
console.log(r.ok ? "Nothing found in any store the Worker can reach." : "FOUND: see above.");
console.log("Not searched from here:", (r.notSearched ?? []).join("; "));
process.exit(r.ok ? 0 : 1);
