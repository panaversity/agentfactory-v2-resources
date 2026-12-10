// The lab's Cloudflare settings, in TypeScript. The Cloudflare CLI (cf 1.0) reads this file, and so
// do the tests: vitest.config.ts passes config: true to Cloudflare's Vitest plugin.
import { bindings, defineConfig, exports } from "cf/config";

// Durable Object and Workflow bindings name the Worker that exports the class: this one.
const worker = "brightline-ap-lab-32";

export default defineConfig({
  worker: {
    name: worker,
    entrypoint: "src/index.ts",
    compatibilityDate: "2026-11-20",
    compatibilityFlags: ["nodejs_compat"],
    env: {
      // MODEL picks the recorded answers: "haiku" or "economy".
      MODEL: bindings.text("haiku"),
      AP_WORKER: bindings.durableObject({ worker, exportName: "ApWorker" }), // Task 2: the Pi Durable worker
      SDK_WORKER: bindings.durableObject({ worker, exportName: "SdkWorker" }), // Task 3: the OpenAI Agents SDK worker
      SDK_DURABLE: bindings.durableObject({ worker, exportName: "DurableSdkWorker" }), // Task 4: the durable SDK worker
      LEDGER: bindings.durableObject({ worker, exportName: "Ledger" }), // the test ledger (src/ledger.ts)
    },
    // Each Durable Object class the Worker exports, with SQLite storage, and each Workflow class.
    // This replaces Wrangler's "migrations" list: cf works out the migration when it deploys.
    exports: {
      ApWorker: exports.durableObject({ storage: "sqlite" }),
      SdkWorker: exports.durableObject({ storage: "sqlite" }),
      DurableSdkWorker: exports.durableObject({ storage: "sqlite" }),
      Ledger: exports.durableObject({ storage: "sqlite" }),
    },
  },
});
