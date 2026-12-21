// What the suite's tests share. No recorded run exists yet, so the tests build a run in memory from Ana's
// labels: each extraction reply is her values as JSON, and each answer is her decision with her line and
// words. These are test doubles, made here on every run. They are not recordings, and no file holds them.
import type { Golden } from "../src/eval/golden.ts";
import type { InvoiceFields } from "../src/extract/invoice-fields.ts";
import type { QuestionLabel } from "../src/eval/golden.ts";
import type { Run } from "../src/eval/run.ts";

export const CORRECT = JSON.stringify({ explanation: "The answer says what the label says.", verdict: "correct" });

export function builtRun(golden: Golden, name = "built-in-the-test", commit: string | null = null): Run {
  const run: Run = { manifest: { recorded: true, name, commit, recorded_on: null, judge: null }, extractions: new Map(), answers: new Map(), verdicts: new Map() };
  for (const c of golden.cases) {
    if (c.kind === "extraction") run.extractions.set(c.id, { reply: JSON.stringify(golden.labels.get(c.id) as InvoiceFields), stop_reason: "end_turn" });
    else {
      const l = golden.labels.get(c.id) as QuestionLabel;
      run.answers.set(c.id, { answer: `${l.decision}. ${l.words.join(", ")}${l.line ? ` (docs/policies/${l.line})` : ""}` });
      run.verdicts.set(c.id, { reply: CORRECT });
    }
  }
  return run;
}

/** The red case's reply: valid against the schema, with the total read as the subtotal. */
export function totalReadAsSubtotal(label: InvoiceFields): { reply: string; stop_reason: string } {
  return { reply: JSON.stringify({ ...label, amountCents: label.subtotalCents }), stop_reason: "end_turn" };
}
