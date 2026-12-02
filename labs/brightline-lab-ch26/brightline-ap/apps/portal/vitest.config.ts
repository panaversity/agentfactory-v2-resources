import { defineConfig } from "vitest/config";

// The portal's own offline tests: npm run test:portal at the top of the repository.
// A prompt file is imported as text, as wrangler.jsonc's Text rule bundles it for the Worker (Lab 24).
export default defineConfig({
  plugins: [{ name: "markdown-as-text", transform: (code: string, id: string) => (id.endsWith(".md") ? `export default ${JSON.stringify(code)};` : undefined) }],
  test: { include: ["test/*.spec.ts"] },
});
