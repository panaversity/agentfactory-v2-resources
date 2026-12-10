// The connector's Cloudflare settings, in TypeScript (the Cloudflare CLI, cf 1.0, reads this file).
// Production is the default; staging is `--mode staging`. Each mode returns a complete Worker:
// nothing is inherited, so the differences between the two sit side by side below.
// The assets folder itself is a build setting, so it is in wrangler.config.ts beside this file.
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
      workersDev: true,
      // Version URLs are public addresses for versions not yet deployed. Production has none.
      previewUrls: staging,
      // Workers Logs: the Worker's console output and errors, kept by the platform for a few days.
      observability: { enabled: true, headSamplingRate: 1 },
      // The data and policy files, copied by `npm run assets`. runWorkerFirst sends every request to
      // the Worker, so no file is ever served directly: the Worker reads them through the ASSETS binding.
      assets: { runWorkerFirst: true },
      env: {
        ASSETS: bindings.assets(),
        // Settings, not secrets. Which company's data is in which folder of the assets (18.12, rule 7).
        // Every other company's token gets "No AP data is connected for <company> yet." from every tool.
        AP_DATA_TENANTS: bindings.text("org_brightline=data,org_conformance=data-conformance"),
        // AP_ISSUER is the sign-in server's issuer, AP_RESOURCE this connector's own address: every
        // token's aud must equal it exactly. Replace "your-subdomain" with your workers.dev subdomain
        // (F8 step 7). On your computer .dev.vars overrides both with 127.0.0.1 addresses.
        AP_ISSUER: bindings.text(
          `https://brightline-auth${staging ? "-staging" : ""}.your-subdomain.workers.dev/api/auth`,
        ),
        AP_RESOURCE: bindings.text(
          `https://brightline-ap-ts${staging ? "-staging" : ""}.your-subdomain.workers.dev/mcp`,
        ),
        // The public keys come from the sign-in server through this service binding, a direct link
        // between two Workers of one account (a Worker cannot fetch another of the same account by its
        // workers.dev address). On your computer, with a 127.0.0.1 issuer, the connector fetches them
        // from AP_ISSUER instead.
        AUTH: bindings.worker({ worker: staging ? "brightline-auth-staging" : "brightline-auth" }),
        // Rule 5: Cloudflare's Rate Limiting binding, one per counter. Per company, and a smaller one per
        // person inside it. namespace is any number you choose, unique in your account.
        RATE_COMPANY: bindings.rateLimit({ namespace: staging ? "1811" : "1801", simple: { limit: 600, period: 60 } }),
        RATE_PERSON: bindings.rateLimit({ namespace: staging ? "1812" : "1802", simple: { limit: 120, period: 60 } }),
      },
      // Secrets, never here. Per mode, from files `npm run keys -- --deploy` made:
      // `npm run secrets:production` and `npm run secrets:staging` (scripts/send-secrets.ts).
      // On your computer they come from .dev.vars, or .dev.vars.staging with --mode staging. Git ignores both.
    },
  };
});
