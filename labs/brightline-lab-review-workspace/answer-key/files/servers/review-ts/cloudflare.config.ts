// Lab 20b: the review workspace connector's Cloudflare settings (the Cloudflare CLI, cf 1.0, reads this
// file). Branch review-app only: it is never deployed from main, and it has no production Worker, so
// only `--mode staging` has its settings. Replace "your-subdomain" with your workers.dev subdomain.
import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => {
  const base = {
    name: "brightline-review-ts",
    entrypoint: "src/worker.ts",
    compatibilityDate: "2026-10-01",
    compatibilityFlags: ["nodejs_compat"],
    workersDev: true,
    previewUrls: false,
  };
  if (mode !== "staging") return { worker: base };
  return {
    worker: {
      ...base,
      name: "brightline-review-ts-staging",
      observability: { enabled: true, headSamplingRate: 1 },
      env: {
        // Its own Hyperdrive configuration, made with the review_writer role's connection string (Wrangler,
        // because cf 1.0 has no caching or connection-string option yet):
        // npx wrangler hyperdrive create brightline-review-staging --connection-string "<DATABASE_URL_REVIEW_WRITER>" --caching-disabled
        HYPERDRIVE: bindings.hyperdrive({ id: "<made by wrangler hyperdrive create brightline-review-staging>" }),
        REVIEW_ISSUER: bindings.text("https://brightline-auth-staging.your-subdomain.workers.dev/api/auth"),
        REVIEW_RESOURCE: bindings.text("https://brightline-review-ts-staging.your-subdomain.workers.dev/mcp"),
        // The lab's day: overdue means due before it.
        REVIEW_AS_OF: bindings.text("2027-03-30"),
        // Claude's sandbox address for the page: the first 32 hex characters of the SHA-256 of
        // REVIEW_RESOURCE, then .claudemcpcontent.com (20.16, Product reference).
        REVIEW_UI_DOMAIN: bindings.text("<first 32 hex of sha256(REVIEW_RESOURCE)>.claudemcpcontent.com"),
        AUTH: bindings.worker({ worker: "brightline-auth-staging" }),
        RATE_COMPANY: bindings.rateLimit({ namespace: "1821", simple: { limit: 600, period: 60 } }),
        RATE_PERSON: bindings.rateLimit({ namespace: "1822", simple: { limit: 120, period: 60 } }),
      },
    },
  };
});
