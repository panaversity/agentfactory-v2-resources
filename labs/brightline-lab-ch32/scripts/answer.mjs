// npm run answer -- <conversation> yes          approve the conversation's waiting approval
// npm run answer -- <conversation> no "reason"  reject it
// In this lab you answer as a learner standing in for Ana Morales.
import { call } from "./lab.mjs";
const [id, yes] = process.argv.slice(2);
if (!id || !yes) { console.error("usage: npm run answer -- <conversation> yes|no"); process.exit(1); }
const s = await call(`/c/${id}/status`);
const a = (s.approvals ?? []).find((x) => x.status === "waiting") ?? (s.approvals ?? [])[0];
if (!a) { console.error("nothing waiting in", id); process.exit(1); }
console.log(JSON.stringify(await call(`/c/${id}/answer`, { taskId: a.taskId, approved: yes === "yes", by: "ana.morales" })));
