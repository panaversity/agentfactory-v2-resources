// npm run assign -- sam@acme.example ap-acme INV-A2001 [idemKey]
// Create an assignment as a signed-in user, through the control plane.
import { callAs } from "./lab.mjs";
const [user, workerId, subject, idemKey = `k-${Date.now().toString(36)}`] = process.argv.slice(2);
if (!subject) { console.error("usage: npm run assign -- <user> <workerId> <invoice> [idemKey]"); process.exit(1); }
console.log(JSON.stringify(await callAs(user, "/platform/assignments", { workerId, subject, idemKey }), null, 1));
