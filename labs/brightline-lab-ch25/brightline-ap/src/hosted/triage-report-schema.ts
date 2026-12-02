// The morning triage report's shape (Lab 23, Task 18): docs/triage-report.schema.json, as a value the
// check can use where there are no files, such as the portal's Worker. tests/hosted.spec.ts fails if this
// and the file ever differ. Change both together.
export const TRIAGE_REPORT_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Morning triage report",
  description:
    "One decision for every open invoice, each with the policy line that supports it, and one total: the sum of every open invoice's amount, in cents.",
  type: "object",
  required: ["decisions", "total_cents"],
  additionalProperties: false,
  properties: {
    decisions: {
      type: "array",
      items: {
        type: "object",
        required: ["invoice", "decision", "citation"],
        additionalProperties: false,
        properties: {
          invoice: { type: "string", pattern: "^INV-[0-9]+$" },
          decision: { type: "string", enum: ["exception", "needs_approval", "urgent", "ready"] },
          citation: { type: "string", pattern: "^([A-Za-z0-9_-]+/)*[A-Za-z0-9-]+\\.md:[0-9]+$" },
        },
      },
    },
    total_cents: { type: "integer", minimum: 0 },
    notes: { type: "array", items: { type: "string" } },
  },
} as const;
