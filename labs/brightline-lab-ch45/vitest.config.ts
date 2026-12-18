import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";

// Three projects. "worker" runs the worker's tests inside the Workers runtime, as in Labs 32 to 41.
// "device" runs in Node on your laptop: Lab 41's kit and Lab 42's (they drive cargo in device/), and the device
// contract tests in tests/devices/ (Lab 42, Tasks 5 and 6), which read and write files beside a machine.
// "twin" (Lab 42) runs the site twin's tests inside the Workers runtime, with the twin's own config in twin/.
// Lab 43 adds its kit to both: tests/kit43.test.ts in Node (the worker's tools and gate, the board) and
// tests/kit43-twin.test.ts in the twin's runtime.
// Lab 44 adds tests/kit44.test.ts to the device project: the packing line's firmware (cargo), the tote mover's
// simulator, and the worker's tools, gate and watch.
// Lab 45 adds tests/kit45.test.ts to the device project: the gateway (gateway/) against the kit's stand-in broker and
// twin, the tags (device/tag-sim) and the cold-room board (device/cold-board), both through cargo.
const device = ["tests/kit41.test.ts", "tests/kit42.test.ts", "tests/kit43.test.ts", "tests/kit44.test.ts", "tests/kit45.test.ts", "tests/devices/**/*.test.ts"];
const twin = ["tests/kit42-twin.test.ts", "tests/kit43-twin.test.ts", "twin/test/**/*.test.ts"];
// The twin imports .yaml files as text, as twin/wrangler.config.ts tells cf's bundler to: this does the same in tests.
const yamlAsText = {
  name: "yaml-as-text",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    return id.endsWith(".yaml") ? { code: `export default ${JSON.stringify(code)};`, map: null } : undefined;
  },
};

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [cloudflareTest({
          config: true, // cloudflare.config.ts, as cf reads it
          miniflare: { bindings: { MODEL: process.env.MODEL ?? "haiku", APPROVAL_SECRET: "test-secret", WEBHOOK_SECRET: "test-webhook-secret",
            // Lab 38: test values for the vault. No test may find them in a log, a trace or the record.
            KEY_LAHORE_FOODS_MODEL: "sk-lab38-lahore-model-NEVER-LOG", KEY_LAHORE_FOODS_PORTAL: "metro-portal-pass-38", KEY_ACME_MODEL: "sk-lab38-acme-model-NEVER-LOG" } },
        })],
        // answer-key/ holds a solution with its own tests: they are not part of your run.
        test: { name: "worker", testTimeout: 30_000, exclude: ["**/node_modules/**", "answer-key/**", "device/**", "twin/**", "machines/**", "gateway/**", ...device, ...twin] },
      },
      {
        // The first cargo build downloads and compiles the pinned crates, so allow it time.
        // One file at a time: the kits share the kit's certificates and cargo's build folder.
        test: { name: "device", environment: "node", include: device, testTimeout: 900_000, hookTimeout: 900_000, fileParallelism: false },
      },
      {
        plugins: [yamlAsText, cloudflareTest({
          config: "twin/cloudflare.config.ts",
          // The twin's test clock: on only in tests, so a test can say what time it is on the reference day.
          miniflare: { bindings: { TWIN_TEST_CLOCK: "on" } },
        })],
        test: { name: "twin", testTimeout: 60_000, include: twin },
      },
    ],
  },
});
