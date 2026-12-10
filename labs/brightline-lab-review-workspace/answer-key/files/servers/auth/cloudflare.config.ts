// The sign-in server's Cloudflare settings, in TypeScript (the Cloudflare CLI, cf 1.0, reads this file).
// Three modes: none (your computer: `npm run dev` serves it at http://127.0.0.1:8719), staging and
// production, each with its own database (F8). Deploy only with `npm run deploy:auth:staging` and
// `npm run deploy:auth`, which name the mode: with no mode the database is the local one, which is
// not a real database at Cloudflare.
import { bindings, defineConfig } from "cf/config";

/** The local database's ID. cf takes IDs, never names, even on your computer. */
export const LOCAL_DB_ID = "00000000-0000-4000-8000-000000000000";

export default defineConfig(({ mode }) => {
  // Replace "your-subdomain" with your workers.dev subdomain, and each database id with the one
  // `cf d1 create` printed (F8 step 3). Neither is a secret. `npm run check:deploy` reports what is
  // still a placeholder, and the deploy scripts refuse to deploy one.
  const at = (worker: string) => `https://${worker}.your-subdomain.workers.dev`;
  const site =
    mode === "staging"
      ? { name: "brightline-auth-staging", dbId: "REPLACE-WITH-STAGING-DATABASE-ID", suffix: "-staging" }
      : mode === "production"
        ? { name: "brightline-auth", dbId: "REPLACE-WITH-PRODUCTION-DATABASE-ID", suffix: "" }
        : { name: "brightline-auth", dbId: LOCAL_DB_ID, suffix: "" };
  const local = mode !== "staging" && mode !== "production";
  return {
    worker: {
      name: site.name,
      entrypoint: "src/worker.ts",
      compatibilityDate: "2026-10-01",
      // Better Auth uses AsyncLocalStorage (node:async_hooks).
      compatibilityFlags: ["nodejs_compat"],
      workersDev: true,
      previewUrls: false,
      observability: { enabled: true, headSamplingRate: 1 },
      env: {
        DB: bindings.d1({ name: site.name, id: site.dbId }),
        // Settings, not secrets. BETTER_AUTH_SECRET and AUTH_ADMIN_KEY come from .dev.vars on your
        // computer (`npm run keys`), and per mode from .secrets/auth.<mode>.env
        // (`npm run keys -- --deploy`), sent with `npm run secrets:auth:<mode>`.
        // Where this sign-in server is reached. The issuer is this plus /api/auth.
        AUTH_BASE_URL: bindings.text(local ? "http://127.0.0.1:8719" : at(site.name)),
        // The connectors these tokens are made for. A token's aud is the one the app asked for
        // (resource). The TypeScript connector:
        MCP_RESOURCE: bindings.text(
          local ? "http://127.0.0.1:8717/mcp" : `${at(`brightline-ap-ts${site.suffix}`)}/mcp`,
        ),
        // The Python connector, at its own address, so a token for one is refused by the other:
        MCP_RESOURCE_PY: bindings.text(
          local ? "http://127.0.0.1:8718/mcp" : `${at(`brightline-ap-py${site.suffix}`)}/mcp`,
        ),
        // Lab 20b, branch review-app only: the review workspace connector, TypeScript and Python.
        // It has no production Worker, so production names neither.
        ...(mode === "production"
          ? {}
          : {
              MCP_RESOURCE_REVIEW: bindings.text(
                local ? "http://127.0.0.1:8757/mcp" : `${at("brightline-review-ts-staging")}/mcp`,
              ),
              MCP_RESOURCE_REVIEW_PY: bindings.text(
                local ? "http://127.0.0.1:8758/mcp" : `${at("brightline-review-py-staging")}/mcp`,
              ),
            }),
      },
    },
  };
});
