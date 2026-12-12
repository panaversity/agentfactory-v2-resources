import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";

export default defineConfig({
  plugins: [cloudflareTest({
    config: true, // cloudflare.config.ts, as cf reads it
    miniflare: { bindings: { MODEL: process.env.MODEL ?? "haiku", APPROVAL_SECRET: "test-secret", WEBHOOK_SECRET: "test-webhook-secret" } },
  })],
  // answer-key/ holds a solution with its own tests: they are not part of your run.
  test: { testTimeout: 30_000, exclude: ["**/node_modules/**", "answer-key/**"] },
});
