// The site twin's Worker (Lab 42). The Cloudflare CLI (cf 1.0) reads this file, and so do the twin's tests:
// vitest.config.ts passes it to Cloudflare's Vitest plugin.
//   Run it locally:  npm run twin   (it runs cf dev in this folder)
// Nothing in it is a secret: device keys are enrolled as public keys in ENROLLMENT, and the twin holds no private key.
import { bindings, defineConfig, exports } from "cf/config";

const worker = "brightline-twin";

export default defineConfig({
  worker: {
    name: worker,
    entrypoint: "src/index.ts",
    compatibilityDate: "2026-12-07",
    env: {
      // One site twin per site, named org:<orgId>:site:<siteId> from the device's enrollment (42.2).
      SITE: bindings.durableObject({ worker, exportName: "SiteTwin" }),
      // Each enrolled device: key:<key id> -> { orgId, siteId, deviceId, publicKey }. Public keys only.
      ENROLLMENT: bindings.kv(),
    },
    exports: {
      SiteTwin: exports.durableObject({ storage: "sqlite" }),
    },
  },
});
