// The lab's Cloudflare settings, in TypeScript. The Cloudflare CLI (cf 1.0) reads this file, and so
// do the tests: vitest.config.ts passes config: true to Cloudflare's Vitest plugin.
// Step 1 creates src/worker.ts. It must export ApWorker, and export Ledger and Records from
// ./ledger and ./db, as AGENTS.md says.
import { bindings, defineConfig, exports } from "cf/config";

// Durable Object and Workflow bindings name the Worker that exports the class: this one.
const worker = "brightline-ap";

export default defineConfig({
  worker: {
    name: worker,
    entrypoint: "src/worker.ts",
    compatibilityDate: "2026-11-20",
    compatibilityFlags: ["nodejs_compat"],
    env: {
      // MODEL picks the recorded answers: "haiku" or "economy". Secrets (APPROVAL_SECRET, DATABASE_URL)
      // are set with `npx cf workers secrets update <NAME>`, never written here.
      MODEL: bindings.text("haiku"),
      LEDGER: bindings.durableObject({ worker, exportName: "Ledger" }), // the test ledger (src/ledger.ts)
      RECORDS: bindings.durableObject({ worker, exportName: "Records" }), // the local stand-in for Postgres (src/db.ts)
      // Step 1: add AP_WORKER: bindings.durableObject({ worker, exportName: "ApWorker" }) here.
    },
    // Each Durable Object class the Worker exports, with SQLite storage, and each Workflow class.
    // This replaces Wrangler's "migrations" list: cf works out the migration when it deploys.
    exports: {
      Ledger: exports.durableObject({ storage: "sqlite" }),
      Records: exports.durableObject({ storage: "sqlite" }),
      // Step 1: add ApWorker: exports.durableObject({ storage: "sqlite" }) here.
    },
  },
});
