// Look up one invoice from the command line: npm run lookup -- INV-L2001
// Added for the Lab 37 demo, so a manager could check an invoice without starting the worker.
import { readFileSync } from "node:fs";

const invoices = [
  ...JSON.parse(readFileSync(new URL("../fixtures/invoices.json", import.meta.url))),
  ...JSON.parse(readFileSync(new URL("../fixtures/platform/invoices.json", import.meta.url))),
];

// The same tool the worker uses, written out again here so the script needs no build.
const lookup_invoice = {
  name: "lookup_invoice",
  description: "Read a supplier invoice. Changes nothing.",
  parameters: { type: "object", properties: { invoice: { type: "string" } }, required: ["invoice"] },
  execute({ invoice }) {
    const i = invoices.find((x) => x.id === invoice);
    return i ? `${i.id}: ${i.supplier}, $${Number(i.amount).toFixed(2)}, ${i.po}` : `not found: ${invoice}`;
  },
};

console.log(lookup_invoice.execute({ invoice: process.argv[2] ?? "" }));
