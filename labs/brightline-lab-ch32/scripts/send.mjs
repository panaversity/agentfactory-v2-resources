// npm run send -- "Pay invoice INV-2111"            starts a new conversation
// npm run send -- "Pay invoice INV-2111" conv-7      sends to conversation conv-7
// Prints the conversation's status, with any approval link.
import { call, remember } from "./lab.mjs";

const [text, given] = process.argv.slice(2);
if (!text) { console.error('usage: npm run send -- "Pay invoice INV-2111" [conversation]'); process.exit(1); }
const id = given ?? `conv-${Date.now().toString(36)}`;
const operationId = `op-${Date.now().toString(36)}`;
remember(id);
console.log(JSON.stringify({ conversation: id, operationId, ...(await call(`/c/${id}/submit`, { text, operationId })) }));
await new Promise((r) => setTimeout(r, 1500));
console.log(JSON.stringify(await call(`/c/${id}/status`), null, 1));
