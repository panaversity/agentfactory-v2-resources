// npm run delete -- <assignmentId>
// Follows the lineage and deletes one assignment from every store (35.7), as the platform's admin.
// It prints what it deleted, and the IDs that prove-deleted needs. It proves nothing itself.
import { callAs } from "./lab.mjs";

const id = process.argv[2];
if (!id) { console.error("usage: npm run delete -- <assignmentId>"); process.exit(1); }
const r = await callAs("ops@brightline.example", `/admin/delete/${id}`, {});
console.log(JSON.stringify(r, null, 1));
