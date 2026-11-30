// npm run learn -- <path> [json body]      (as Ana, the AP manager, for the worker ap-acme)
//   npm run learn -- load-month '{}'        npm run learn -- dream '{}'        npm run learn -- candidates
//   npm run learn -- candidates/<id>        npm run learn -- approve/<id> '{}'  npm run learn -- canary/<approvalId> '{}'
//   npm run learn -- run '{"n":100}'        npm run learn -- check-canary '{}'  npm run learn -- report?month=2026-11
// Set LAB_USER or LAB_WORKER to act as someone else, or on another worker.
import { callAs } from "./lab.mjs";
const [path, body] = process.argv.slice(2);
if (!path) { console.error("usage: npm run learn -- <path> [json body]"); process.exit(1); }
const user = process.env.LAB_USER ?? "ana@acme.example", worker = process.env.LAB_WORKER ?? "ap-acme";
console.log(JSON.stringify(await callAs(user, `/learning/${worker}/${path}`, body ? JSON.parse(body) : undefined), null, 1));
