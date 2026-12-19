// Build settings for the Wrangler bundler that cf uses (experimental: the format can still change).
// The .sql migration files are bundled as text, so the Worker can run them.
import { defineWranglerConfig } from "wrangler/experimental-config";

export default defineWranglerConfig({
  rules: [{ type: "Text", globs: ["**/*.sql"], fallthrough: true }],
});
