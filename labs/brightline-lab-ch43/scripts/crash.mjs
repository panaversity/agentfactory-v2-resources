// npm run crash: the next post_invoice crashes its Durable Object right after the ledger call.
// npm run crash -- after-create (Lab 34): the next start_reconciliation crashes right after creating the Workflow.
// Then send an invoice under $500 and read the ledger with: npm run ledger
import { call } from "./lab.mjs";
const at = process.argv[2] === "after-create" ? "after-create" : "post";
console.log(JSON.stringify(await call(`/ledger/crash?at=${at}`, {})));
console.log(at === "post" ? "Armed. The next post crashes the worker right after the ledger call." : "Armed. The next start_reconciliation crashes right after it creates the Workflow.");
