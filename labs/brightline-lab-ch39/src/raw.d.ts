// The lab ships this file: it lets TypeScript read imports such as "../fixtures/ambient/reference-day.jsonl?raw".
declare module "*?raw" {
  const text: string;
  export default text;
}
