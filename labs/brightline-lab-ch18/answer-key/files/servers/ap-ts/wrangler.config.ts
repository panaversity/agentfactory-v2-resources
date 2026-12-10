// Build settings for the Wrangler bundler that cf uses (experimental: the format can still change).
// The assets folder is filled by `npm run assets`; cloudflare.config.ts binds it as ASSETS.
import { defineWranglerConfig } from "wrangler/experimental-config";

export default defineWranglerConfig({ assetsDirectory: "./assets" });
