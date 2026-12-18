// npm run inject -- canary-error
// The next assignment that runs on the canary release makes one critical error (a payment to the wrong supplier).
import { callAs } from "./lab.mjs";
const fault = process.argv[2] ?? "canary-error";
const worker = process.env.LAB_WORKER ?? "ap-acme";
console.log(JSON.stringify(await callAs("ana@acme.example", `/learning/${worker}/inject`, { fault }), null, 1));
