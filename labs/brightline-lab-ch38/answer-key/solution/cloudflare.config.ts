// The lab's Cloudflare settings, in TypeScript. The Cloudflare CLI (cf 1.0) reads this file, and so
// do the tests: vitest.config.ts passes config: true to Cloudflare's Vitest plugin.
import { bindings, defineConfig, exports, triggers } from "cf/config";

// Durable Object and Workflow bindings name the Worker that exports the class: this one.
const worker = "brightline-ap";

export default defineConfig({
  worker: {
    name: worker,
    entrypoint: "src/worker.ts",
    compatibilityDate: "2026-11-20",
    compatibilityFlags: ["nodejs_compat"],
    triggers: [
      triggers.scheduled({ schedule: "0 * * * *" }), // every hour, in UTC; the handler decides per client
      triggers.queue({ name: "brightline-invoices", maxBatchSize: 10, maxBatchTimeout: 1, maxRetries: 5 }),
      // Lab 38: handoffs to the collections worker; after 3 failed tries a message goes to the dead-letter queue.
      triggers.queue({ name: "brightline-handoffs", maxBatchSize: 10, maxBatchTimeout: 1, maxRetries: 3, deadLetterQueue: "brightline-handoffs-dlq" }),
    ],
    env: {
      // MODEL picks the recorded answers: "haiku" or "economy". Secrets (APPROVAL_SECRET, WEBHOOK_SECRET, DATABASE_URL)
      // are set with `npx cf workers secrets update <NAME>`, never written here.
      MODEL: bindings.text("haiku"),
      AP_WORKER: bindings.durableObject({ worker, exportName: "ApWorker" }),
      LEDGER: bindings.durableObject({ worker, exportName: "Ledger" }), // the test ledger (src/ledger.ts)
      RECORDS: bindings.durableObject({ worker, exportName: "Records" }), // the local stand-in for Postgres (src/db.ts)
      COORDINATOR: bindings.durableObject({ worker, exportName: "Coordinator" }), // Lab 34: one per worker
      FILES: bindings.r2({ name: "brightline-files" }), // Lab 35: one prefix per tenant
      RECONCILE: bindings.workflow({ worker, name: "reconcile", exportName: "Reconcile" }),
      DREAMING: bindings.workflow({ worker, name: "dreaming", exportName: "Dreaming" }), // Lab 36
      EVALUATE: bindings.workflow({ worker, name: "evaluate", exportName: "Evaluate" }), // Lab 36
      INVOICES: bindings.queue({ name: "brightline-invoices" }),
      HANDOFFS: bindings.queue({ name: "brightline-handoffs" }),         // Lab 38
      HANDOFFS_DLQ: bindings.queue({ name: "brightline-handoffs-dlq" }), // Lab 38: read by a person
    },
    // Each Durable Object class the Worker exports, with SQLite storage, and each Workflow class.
    // This replaces Wrangler's "migrations" list: cf works out the migration when it deploys.
    exports: {
      ApWorker: exports.durableObject({ storage: "sqlite" }),
      Ledger: exports.durableObject({ storage: "sqlite" }),
      Records: exports.durableObject({ storage: "sqlite" }),
      Coordinator: exports.durableObject({ storage: "sqlite" }),
      Reconcile: exports.workflow({ name: "reconcile" }),
      Dreaming: exports.workflow({ name: "dreaming" }),
      Evaluate: exports.workflow({ name: "evaluate" }),
    },
  },
});
