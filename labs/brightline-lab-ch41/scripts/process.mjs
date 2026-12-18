// npm run process -- recon-acme-2026-11     the process record, the Workflow's status and any publication
import { call } from "./lab.mjs";
const [id = "recon-acme-2026-11"] = process.argv.slice(2);
console.log(JSON.stringify(await call(`/process/${id}`), null, 1));
