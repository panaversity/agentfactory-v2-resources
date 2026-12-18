// npm run review -- recon-acme-2026-11 yes            approve the report, as the reviewer clicking the link
// npm run review -- recon-acme-2026-11 no "reason"    reject it, with a reason
// You answer as a learner standing in for Ana Morales.
import { call } from "./lab.mjs";
const [processId, yes, reason = ""] = process.argv.slice(2);
if (!processId || !yes) { console.error('usage: npm run review -- <processId> yes|no ["reason"]'); process.exit(1); }
const p = await call(`/process/${processId}`);
const link = p.reviewLink;
if (!link) { console.error(`${processId} has no review link yet:`, JSON.stringify(p.record)); process.exit(1); }
const token = new URL(link).searchParams.get("token");
console.log(JSON.stringify(await call(`/review?token=${token}`, { approved: yes === "yes", reason })));
