import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";

export default defineConfig({
  plugins: [cloudflareTest({
    wrangler: { configPath: "./wrangler.jsonc" },
    miniflare: { bindings: { MODEL: process.env.MODEL ?? "haiku" } },
  })],
  // answer-key/ holds a solution with its own tests: they are not part of your run.
  test: { exclude: ["**/node_modules/**", "answer-key/**"], testTimeout: 30_000 },
});
