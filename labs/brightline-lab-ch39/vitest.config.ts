import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";

export default defineConfig({
  plugins: [cloudflareTest({
    config: true, // cloudflare.config.ts, as cf reads it
    miniflare: { bindings: { MODEL: process.env.MODEL ?? "haiku", APPROVAL_SECRET: "test-secret", WEBHOOK_SECRET: "test-webhook-secret",
      // Lab 38: test values for the vault. No test may find them in a log, a trace or the record.
      KEY_LAHORE_FOODS_MODEL: "sk-lab38-lahore-model-NEVER-LOG", KEY_LAHORE_FOODS_PORTAL: "metro-portal-pass-38", KEY_ACME_MODEL: "sk-lab38-acme-model-NEVER-LOG" } },
  })],
  // answer-key/ holds a solution with its own tests: they are not part of your run.
  test: { testTimeout: 30_000, exclude: ["**/node_modules/**", "answer-key/**"] },
});
