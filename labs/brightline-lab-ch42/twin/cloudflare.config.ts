// The site twin's Worker (Lab 42): its own Worker, beside the worker's. The Cloudflare CLI (cf 1.0) reads this file,
// and so do the twin's tests: vitest.config.ts passes it to Cloudflare's Vitest plugin.
//   Run it locally:  npm run twin   (it runs cf dev in this folder)
// Task 2 adds the site twin's Durable Object (and the enrollment store) here. Nothing in it is a secret.
import { defineConfig } from "cf/config";

const worker = "brightline-twin";

export default defineConfig({
  worker: {
    name: worker,
    entrypoint: "src/index.ts",
    compatibilityDate: "2026-12-07",
    env: {},
    exports: {},
  },
});
