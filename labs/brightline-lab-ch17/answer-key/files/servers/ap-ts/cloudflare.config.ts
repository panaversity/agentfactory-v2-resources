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
      },
      // Secrets, never here. Per mode, from files `npm run keys -- --deploy` made:
      // `npm run secrets:production` and `npm run secrets:staging` (scripts/send-secrets.ts).
      // On your computer they come from .dev.vars, or .dev.vars.staging with --mode staging. Git ignores both.
    },
  };
});
