// A prompt file, bundled as text: wrangler.jsonc's Text rule for the Worker, and vitest.config.ts for the tests.
declare module "*.md" {
  const text: string;
  export default text;
}
