// Build settings for the Wrangler bundler that cf uses (experimental: the format can still change).
// The reference file is bundled as text, so the twin reads its limits from device/cold-room.reference.yaml (Task 4).
import { defineWranglerConfig } from "wrangler/experimental-config";

export default defineWranglerConfig({
  rules: [{ type: "Text", globs: ["**/*.yaml"], fallthrough: true }],
});
