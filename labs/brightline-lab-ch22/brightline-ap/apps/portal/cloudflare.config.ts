// The AP portal's Cloudflare settings, in TypeScript (the Cloudflare CLI, cf 1.0, reads this file).
// Only its staging and matrix Workers are deployed in this lab: `npm run deploy:staging` in apps/portal/
// publishes brightline-portal-staging (Task 10a), and the matrix copy, brightline-portal-matrix, is
// deployed with each planted bug (Task 12b), with `npx cf deploy --mode matrix`.
// Production (no mode) is an extension: Task 21 writes it up in docs/deploy.md, and this lab does not run it.
import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => {
  // The matrix copy is the same code against staging's sign-in server and connector.
  const site = mode === "staging" || mode === "matrix" ? "-staging" : "";
  const name = mode === "staging" ? "brightline-portal-staging"
    : mode === "matrix" ? "brightline-portal-matrix"
    : "brightline-portal";
  return {
    worker: {
      name,
      entrypoint: "src/index.ts",
      compatibilityDate: "2026-10-01",
      workersDev: true,
      previewUrls: false,
      observability: { enabled: true, headSamplingRate: 1 },
      env: {
        // Settings, not secrets. Replace "your-subdomain" with your workers.dev subdomain, from docs/addresses.md.
        // AP_ISSUER is the sign-in server's issuer, AP_RESOURCE the connector's address (every access token's aud).
        AP_ISSUER: bindings.text(`https://brightline-auth${site}.your-subdomain.workers.dev/api/auth`),
        AP_RESOURCE: bindings.text(`https://brightline-ap-ts${site}.your-subdomain.workers.dev/mcp`),
        PORTAL_URL: bindings.text(`https://${name}.your-subdomain.workers.dev`),
        // The sign-in server, through a service binding: a Worker cannot fetch another of the same account by its
        // workers.dev address. The portal sends its token requests through env.AUTH.fetch (src/sign-in.ts).
        AUTH: bindings.worker({ worker: `brightline-auth${site}` }),
        // Task 9 adds the portal's own D1 database here, for its tables (never the sign-in server's), the same
        // one for staging and matrix (the matrix copy works on staging's portal tables):
        //   DB: bindings.d1({ name: "brightline-portal-staging", id: "<made by cf d1 create>" }),
        // and you apply its migrations with `npx cf d1 migrations apply <that id> --dir migrations`.
      },
      // Secrets, never here: you set them with `npx cf workers secrets update <NAME> --mode staging` in
      // apps/portal/, pasting each value at the prompt (Tasks 9, 10a and 17 say where each comes from), and
      // once more with --mode matrix (Task 12b). Agents may not run that command.
    },
  };
});
