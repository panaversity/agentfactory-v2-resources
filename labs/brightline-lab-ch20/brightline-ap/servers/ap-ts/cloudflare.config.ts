// The connector's Cloudflare settings, in TypeScript (the Cloudflare CLI, cf 1.0, reads this file).
// Production is the default; staging is `--mode staging`. Each mode returns a complete Worker:
// nothing is inherited, so the differences between the two sit side by side below.
import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => {
  const staging = mode === "staging";
  return {
    worker: {
      // Production: `npm run deploy` publishes https://brightline-ap-ts.<your-subdomain>.workers.dev/mcp
      // Staging: `npm run deploy:staging` publishes a separate Worker, brightline-ap-ts-staging.
      name: staging ? "brightline-ap-ts-staging" : "brightline-ap-ts",
      entrypoint: "src/worker.ts",
      compatibilityDate: "2026-10-01",
      // node-postgres (pg) needs Node's APIs in the Worker.
      compatibilityFlags: ["nodejs_compat"],
      workersDev: true,
      // Version URLs are public addresses for versions not yet deployed. Production has none.
      previewUrls: staging,
      // Workers Logs: the Worker's console output and errors, kept by the platform for a few days.
      observability: { enabled: true, headSamplingRate: 1 },
      // Chapter 19: the data is in Postgres, not shipped with the Worker, so there are no assets.
      env: {
        // Settings, not secrets. Which company has data is a row in the database's tenants table:
        // a company with no row gets "No AP data is connected for <company> yet." from every tool.
        // AP_ISSUER is the sign-in server's issuer, AP_RESOURCE this connector's own address: every
        // token's aud must equal it exactly. Replace "your-subdomain" with your workers.dev subdomain
        // (F8 step 7). On your computer .dev.vars overrides both with 127.0.0.1 addresses.
        AP_ISSUER: bindings.text(
          `https://brightline-auth${staging ? "-staging" : ""}.your-subdomain.workers.dev/api/auth`,
        ),
        AP_RESOURCE: bindings.text(
          `https://brightline-ap-ts${staging ? "-staging" : ""}.your-subdomain.workers.dev/mcp`,
        ),
        // The business database, through Hyperdrive (field guide F3). The configuration is made with
        // caching disabled, so no company's query result is ever served to another (19.9), and with
        // the reader role's direct connection string. The id comes from `npx wrangler hyperdrive create
        // … --caching-disabled`: Wrangler, because cf 1.0 has no caching or connection-string option yet.
        // On your computer, `cf dev` uses CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE instead.
        HYPERDRIVE: bindings.hyperdrive({
          id: staging
            ? "<made by wrangler hyperdrive create brightline-ap-staging>"
            : "<made by wrangler hyperdrive create brightline-ap-production>",
        }),
        // Workers AI, for embedding policy questions (bge-m3, field guide F4).
        AI: bindings.ai({}),
        // The public keys come from the sign-in server through this service binding, a direct link
        // between two Workers of one account (a Worker cannot fetch another of the same account by its
        // workers.dev address). On your computer, with a 127.0.0.1 issuer, the connector fetches them
        // from AP_ISSUER instead.
        AUTH: bindings.worker({ worker: staging ? "brightline-auth-staging" : "brightline-auth" }),
        // Rule 5: Cloudflare's Rate Limiting binding, one per counter. Per company, and a smaller one per
        // person inside it. The namespace is any number you choose, unique in your account.
        RATE_COMPANY: bindings.rateLimit({
          namespace: staging ? "1811" : "1801",
          simple: { limit: 600, period: 60 },
        }),
        RATE_PERSON: bindings.rateLimit({
          namespace: staging ? "1812" : "1802",
          simple: { limit: 120, period: 60 },
        }),
        // Secrets, never here. Per mode, from the files `npm run keys -- --deploy` made, sent with
        // `npm run secrets:production` and `npm run secrets:staging`. On your computer they come
        // from .dev.vars, or .dev.vars.staging with --mode staging. Git ignores both.
      },
    },
  };
});
