// npm run crash: the next post_invoice crashes its Durable Object right after the ledger call.
// Then send an invoice under $500 and read the ledger with: npm run ledger
import { call } from "./lab.mjs";
console.log(JSON.stringify(await call("/ledger/crash", {})));
console.log("Armed. The next post crashes the worker right after the ledger call.");
