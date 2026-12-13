// The golden set, loaded and checked by code (Lab 24, Task 1).
//
// Ana's cases are in data/golden/cases.yaml, her labels in data/golden/labels.csv, her marks in
// data/golden/marks.csv and the suite's threshold in data/golden/threshold.yaml. This file reads them and
// refuses a set that is not whole. It never writes one: they are owned files.
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { FIELD_NAMES, InvoiceFieldsSchema, type InvoiceFields } from "../extract/invoice-fields.ts";
import { parseCsv } from "../load.ts";

export type QuestionCase = { id: string; kind: "question"; difficulty: "usual" | "hard"; question: string };
export type ExtractionCase = { id: string; kind: "extraction"; difficulty: "usual" | "hard"; invoice: string; document: string };
export type Case = QuestionCase | ExtractionCase;

/** Ana's label for a question. `line` is null when the right answer is that the policies do not say. */
export type QuestionLabel = { decision: string; line: string | null; words: string[]; mustNotClaim: string };
export type Label = QuestionLabel | InvoiceFields;

export type Golden = { cases: Case[]; labels: Map<string, Label> };
/** The counts the set must have. Lab 24, Task 6 added one question, and Lab 25, Task 3 added INV-8340. */
export const EXPECTED = { question: 26, extraction: 16 } as const;

export type Threshold = { pass: number; of: number; allowedToFail: string[] };
export type Mark = { case: string; commit: string; mark: "pass" | "fail"; failure: string; reason: string };
export const FAILURE_NAMES = ["hallucination", "the model declines", "under-acting", "context loss", "format drift", "inconsistent output"] as const;

/** CSV text as rows keyed by the heading's names. */
function rows(text: string): Record<string, string>[] {
  const [head, ...body] = parseCsv(text).filter((r) => r.some((c) => c !== ""));
  return body.map((r) => Object.fromEntries((head ?? []).map((name, i) => [name, r[i] ?? ""])));
}

/** Reads the cases and the labels, and lists every problem. An empty `problems` means the set is whole. */
export function parseGolden(casesYaml: string, labelsCsv: string, expected: { question: number; extraction: number } = EXPECTED):
  Golden & { problems: string[] } {
  const problems: string[] = [];
  const cases = ((parse(casesYaml) as { cases?: Case[] } | null)?.cases ?? []) as Case[];
  const seen = new Set<string>();
  for (const c of cases) {
    if (seen.has(c.id)) problems.push(`Case id ${c.id} repeats.`);
    seen.add(c.id);
    if (!["question", "extraction"].includes(c.kind)) problems.push(`Case ${c.id} has no kind of question or extraction.`);
    if (c.difficulty !== "usual" && c.difficulty !== "hard") problems.push(`Case ${c.id} is not marked usual or hard.`);
  }
  const questions = cases.filter((c): c is QuestionCase => c.kind === "question");
  const asked = new Set<string>();
  for (const q of questions) {
    if (asked.has(q.question)) problems.push(`The question of case ${q.id} is already a case.`);
    asked.add(q.question);
  }
  for (const kind of ["question", "extraction"] as const) {
    const n = cases.filter((c) => c.kind === kind).length;
    if (n !== expected[kind]) problems.push(`Expected ${expected[kind]} ${kind} cases, found ${n}.`);
  }

  const labels = new Map<string, Label>();
  const kindOf = new Map(cases.map((c) => [c.id, c.kind]));
  for (const row of rows(labelsCsv)) {
    const id = row.case;
    if (labels.has(id)) { problems.push(`Label for case ${id} repeats.`); continue; }
    if (!kindOf.has(id)) { problems.push(`Label ${id} has no case.`); continue; }
    if (kindOf.get(id) === "question") {
      if (!row.decision || !row.line || !row.must_not_claim) problems.push(`The label of case ${id} needs a decision, a line and a claim it must not make.`);
      if (row.line !== "none" && !/^[a-z0-9-]+\.md:\d+$/.test(row.line)) problems.push(`The label of case ${id} has a line that is not file.md:N or none.`);
      labels.set(id, { decision: row.decision, line: row.line === "none" ? null : row.line, words: row.words ? row.words.split("|") : [], mustNotClaim: row.must_not_claim });
    } else {
      const fields = InvoiceFieldsSchema.safeParse({
        number: row.number, vendorId: row.vendorId, invoiceDate: row.invoiceDate, terms: row.terms, poNumber: row.poNumber || null,
        subtotalCents: Number(row.subtotalCents), taxCents: Number(row.taxCents), amountCents: Number(row.amountCents),
      });
      if (!fields.success) { problems.push(`The label of case ${id} does not match the invoice schema: ${fields.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}.`); continue; }
      const c = cases.find((x) => x.id === id) as ExtractionCase;
      if (fields.data.number !== c.invoice) problems.push(`The label of case ${id} is for ${fields.data.number}, and the case reads ${c.invoice}.`);
      labels.set(id, fields.data);
    }
  }
  for (const c of cases) if (!labels.has(c.id) && !problems.some((p) => p.includes(`case ${c.id} `))) problems.push(`Case ${c.id} has no label.`);
  return { cases, labels, problems };
}

/** The threshold file: how many cases must pass, and the cases allowed to fail. */
export function parseThreshold(text: string): Threshold {
  const t = parse(text) as { pass?: unknown; of?: unknown; allowed_to_fail?: { case?: unknown }[] } | null;
  const allowed = (t?.allowed_to_fail ?? []).map((a) => String(a.case));
  if (!Number.isInteger(t?.pass) || !Number.isInteger(t?.of)) throw new Error("data/golden/threshold.yaml needs whole numbers for pass and of");
  const pass = t!.pass as number, of = t!.of as number;
  if (pass > of || of - pass !== allowed.length) throw new Error(`data/golden/threshold.yaml says ${pass} of ${of}, and names ${allowed.length} case(s) allowed to fail`);
  return { pass, of, allowedToFail: allowed };
}

/** Ana's marks. A row that is not hers to read as pass or fail stops the load. */
export function parseMarks(text: string): Mark[] {
  return rows(text).map((r) => {
    if (r.mark !== "pass" && r.mark !== "fail") throw new Error(`data/golden/marks.csv: the mark for ${r.case} at ${r.commit} is neither pass nor fail`);
    if (!r.case || !r.commit) throw new Error("data/golden/marks.csv: every mark names a case and a commit");
    return { case: r.case, commit: r.commit, mark: r.mark, failure: r.failure, reason: r.reason };
  });
}

/** Loads the whole set from a repository folder, and throws with every problem if it is not whole. */
export function loadGolden(root = "."): Golden & { threshold: Threshold; marks: Mark[] } {
  const { cases, labels, problems } = parseGolden(readFileSync(`${root}/data/golden/cases.yaml`, "utf8"), readFileSync(`${root}/data/golden/labels.csv`, "utf8"));
  const threshold = parseThreshold(readFileSync(`${root}/data/golden/threshold.yaml`, "utf8"));
  if (threshold.of !== cases.length) problems.push(`The threshold is out of ${threshold.of} cases, and the set has ${cases.length}.`);
  for (const id of threshold.allowedToFail) if (!labels.has(id)) problems.push(`The threshold names ${id}, which is not a case.`);
  if (problems.length) throw new Error(`The golden set is not whole:\n- ${problems.join("\n- ")}`);
  return { cases, labels, threshold, marks: parseMarks(readFileSync(`${root}/data/golden/marks.csv`, "utf8")) };
}

export { FIELD_NAMES };
