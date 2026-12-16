// npm run platform -- <user> <path> [json body]
//   npm run platform -- ana@acme.example /platform/workers '{"id":"ap-acme","contractId":"ap-rc-3-acme"}'
//   npm run platform -- sam@acme.example /platform/workers
//   npm run platform -- sam@acme.example /trace/corr-1234abcd
import { callAs } from "./lab.mjs";
const [user, path, body] = process.argv.slice(2);
if (!path) { console.error("usage: npm run platform -- <user> <path> [json body]"); process.exit(1); }
console.log(JSON.stringify(await callAs(user, path, body ? JSON.parse(body) : undefined), null, 1));
