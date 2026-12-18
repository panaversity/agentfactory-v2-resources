// npm run ledger: every post in the test ledger, and how many times post was called.
import { call } from "./lab.mjs";
console.log(JSON.stringify(await call("/ledger"), null, 1));
