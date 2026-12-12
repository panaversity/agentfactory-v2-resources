// The lab ships this file: it lets TypeScript read imports such as "../fixtures/bricks/handoffs.jsonl?raw" in tests/kit38.test.ts.
declare module "*?raw" {
  const text: string;
  export default text;
}
