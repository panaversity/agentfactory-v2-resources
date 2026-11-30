// npm run revoke -- "reason"      stop the worker: conversations refuse to post, Workflows stop before publishing
// npm run revoke -- --undo        allow it again; held web events are routed
import { call } from "./lab.mjs";
const [arg = "revoked by the learner"] = process.argv.slice(2);
console.log(JSON.stringify(arg === "--undo" ? await call("/coordinator/unrevoke", { by: "learner" }) : await call("/coordinator/revoke", { reason: arg, by: "learner" }), null, 1));
