// The suite (Lab 24, Tasks 2 to 6): every case of the golden set, marked, with who marked it.
//
// Code marks all the cases. For an extraction it compares every field with Ana's value. For a question it
// checks that the answer cites her line and contains her words. It never checks the order of two steps with
// words: that is the judge's job (src/eval/judge.ts). The judge reads the question answers, one trial each,
// and never an extraction. An answer the judge marks `incorrect` or `unknown` waits for Ana's mark in
// data/golden/marks.csv, stored by case and by the commit whose answer she read. Her pass passes it, her
// fail fails the suite, and without her mark the suite stays red.
//
// The suite passes the checks by code only when at least `pass` cases pass and every failing case is one the
// threshold file names. This file calls no model. It marks a run folder: recorded answers on replay, or the
// answers a live run just stored (scripts/eval.ts).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { checkReply, EXTRACT_SCHEMA_FILE, extractionRequest } from "../extract/extract-invoice.ts";
import { replayGates, type ApiResponse, type GateDeps } from "../extract/gates.ts";
import { FIELD_NAMES, type InvoiceFields } from "../extract/invoice-fields.ts";
import type { JsonSchema } from "../extract/json-schema.ts";
import type { Tables } from "../extract/validate.ts";
import { parseCsv } from "../load.ts";
import { citesPolicyLine } from "../rules/cites.ts";
import type { Case, Golden, Mark, QuestionLabel, Threshold } from "./golden.ts";
import { parseVerdict, type Verdict } from "./judge.ts";

export const REPLAY_DIR = "tests/fixtures/eval";
export const AGREEMENT_FILE = "eval/judge-agreement.json";

export type Manifest = { recorded: boolean; name: string; commit: string | null; recorded_on: string | null; judge: unknown; note?: string; [key: string]: unknown };
export type Run = {
  manifest: Manifest;
  extractions: Map<string, RecordedExtraction>;
  answers: Map<string, { answer: string; [key: string]: unknown }>;
  verdicts: Map<string, { reply: string }>;
};

/** A run folder that holds no run yet. The suite stops with this, and says what is missing. */
export class NotRecorded extends Error {}

/** Reads a run folder: manifest.json, extractions/, answers/ and verdicts/, one file a case. */
export function loadRun(dir: string): Run {
  if (!existsSync(`${dir}/manifest.json`)) throw new NotRecorded(`${dir} holds no run: it has no manifest.json.`);
  const manifest = JSON.parse(readFileSync(`${dir}/manifest.json`, "utf8")) as Manifest;
  if (manifest.recorded !== true) throw new NotRecorded(`${dir} holds no recorded run yet. ${manifest.note ?? ""}`.trim());
  const folder = <T>(name: string) => {
    const out = new Map<string, T>();
    if (!existsSync(`${dir}/${name}`)) return out;
    for (const file of readdirSync(`${dir}/${name}`).filter((f) => f.endsWith(".json")).sort()) {
      const value = JSON.parse(readFileSync(`${dir}/${name}/${file}`, "utf8")) as T & { case: string };
      out.set(value.case, value);
    }
    return out;
  };
  return { manifest, extractions: folder("extractions"), answers: folder("answers"), verdicts: folder("verdicts") };
}

export type CodeMark = { pass: boolean; problems: string[]; fields?: InvoiceFields; gate?: string };

/** One recorded extraction. Before Lab 25's schema it is one reply's text. Under the schema it is an exchange:
 *  every response, in order, exactly as each came back (the one that asks for get_invoice, then the answer). */
export type RecordedExtraction = { reply?: string; stop_reason?: string | null; responses?: ApiResponse[] };

/** What the gates need to judge a recorded exchange: the full schema, Brightline's tables and the invoice's text. */
export type ExtractChecks = { schema: JsonSchema; tables: Tables; textOf: (invoice: string) => string };

/** Reads them from a repository folder: the schema file, data/vendors.csv and data/purchase-orders.csv. */
export function loadExtractChecks(root = "."): ExtractChecks {
  const column = (file: string, name: string) => {
    const [head, ...rows] = parseCsv(readFileSync(`${root}/data/${file}`, "utf8")).filter((r) => r.some((c) => c !== ""));
    return new Set(rows.map((r) => r[(head ?? []).indexOf(name)] ?? ""));
  };
  return {
    schema: JSON.parse(readFileSync(`${root}/${EXTRACT_SCHEMA_FILE}`, "utf8")) as JsonSchema,
    tables: { vendorIds: column("vendors.csv", "vendor_id"), poNumbers: column("purchase-orders.csv", "po_number") },
    textOf: (invoice) => readFileSync(`${root}/data/golden/invoices/${invoice}.txt`, "utf8"),
  };
}

/** An extraction, marked by code. The recorded answer goes through the same checks as a live one: an exchange
 *  through the three gates (Lab 25), and a reply recorded before the schema through Lab 24's check and Task 1's
 *  total check. An answer the code would not accept fails as needs_review. One it accepts must then equal
 *  Ana's value in every field. */
export function markExtraction(label: InvoiceFields, recorded: RecordedExtraction | undefined, checks?: ExtractChecks): CodeMark {
  if (!recorded || (recorded.reply === undefined && !recorded.responses)) return { pass: false, problems: ["No answer is recorded for this case."] };
  let fields: InvoiceFields;
  if (recorded.responses) {
    if (!checks) throw new Error("A recorded exchange needs the schema and the tables: pass loadExtractChecks().");
    const deps: GateDeps = { schema: checks.schema, tables: checks.tables, invoice: { ref: label.number, text: checks.textOf(label.number) } };
    const { result } = replayGates(recorded.responses, extractionRequest(label.number, "", "", checks.schema), deps);
    if (result.status === "needs_review") return { pass: false, gate: result.gate, problems: [`needs_review at the gate "${result.gate}": ${result.reason}`] };
    fields = result.fields;
  } else {
    const checked = checkReply(recorded.reply ?? "", recorded.stop_reason ?? "end_turn");
    if (checked.status === "needs_review") return { pass: false, problems: [`needs_review: ${checked.reason}`] };
    fields = checked.fields;
  }
  const problems = FIELD_NAMES.filter((f) => fields[f] !== label[f])
    .map((f) => `${f} is ${JSON.stringify(fields[f])}, and Ana's value is ${JSON.stringify(label[f])}`);
  return { pass: problems.length === 0, problems, fields };
}

/** A question's answer, marked by code: it cites her line and contains her words. When her label says the
 *  policies do not say, the answer must cite no policy line at all. The order of two steps is not checked. */
export function markQuestion(label: QuestionLabel, answer: string | undefined): CodeMark {
  if (!answer || !answer.trim()) return { pass: false, problems: ["No answer is recorded for this case."] };
  const problems: string[] = [];
  if (label.line === null) { if (citesPolicyLine(answer)) problems.push("cites a policy line, and Ana's label says the policies do not say"); }
  else if (!answer.includes(label.line)) problems.push(`does not cite ${label.line}`);
  const lower = answer.toLowerCase();
  for (const word of label.words) if (!lower.includes(word.toLowerCase())) problems.push(`does not contain "${word}"`);
  return { pass: problems.length === 0, problems };
}

export type CaseResult = {
  id: string; kind: Case["kind"]; title: string; code: CodeMark; allowed: boolean;
  judge?: Verdict; ana?: Mark; waiting: boolean; markedBy: string;
};
export type HeldOutAgreement = { judge_model: string; rubric_commit: string; answers: number; agreed: number; passes: { agreed: number; of: number }; fails: { agreed: number; of: number } };
export type Report = {
  run: Manifest; cases: CaseResult[]; threshold: Threshold;
  codePassed: number; codeOk: boolean; notAllowed: string[];
  judged: { correct: number; incorrect: number; unknown: number };
  waiting: CaseResult[]; anaFailed: CaseResult[]; agreement: HeldOutAgreement | null; green: boolean;
};

/** A mark is for one case at one commit. A run made at commit abc1234 is matched by a mark that names
 *  abc1234 or a longer form of it, and a named run, such as recorded-own, by its name. */
export function markFor(marks: readonly Mark[], caseId: string, run: Pick<Manifest, "commit" | "name">): Mark | undefined {
  const same = (commit: string) => commit === run.name || (run.commit !== null && commit.length >= 7 && (run.commit.startsWith(commit) || commit.startsWith(run.commit)));
  return marks.filter((m) => m.case === caseId && same(m.commit)).at(-1);
}

/** Marks one run against the golden set. `withJudge` is false only before the judge exists (Task 2). */
export function runSuite(golden: Golden, threshold: Threshold, marks: readonly Mark[], run: Run, agreement: HeldOutAgreement | null, withJudge = true, checks?: ExtractChecks): Report {
  const allowed = new Set(threshold.allowedToFail);
  const cases: CaseResult[] = golden.cases.map((c) => {
    const label = golden.labels.get(c.id)!;
    if (c.kind === "extraction") {
      const code = markExtraction(label as InvoiceFields, run.extractions.get(c.id), checks);
      return { id: c.id, kind: c.kind, title: c.invoice, code, allowed: allowed.has(c.id), waiting: false, markedBy: "code" };
    }
    const code = markQuestion(label as QuestionLabel, run.answers.get(c.id)?.answer);
    if (!withJudge) return { id: c.id, kind: c.kind, title: c.question, code, allowed: allowed.has(c.id), waiting: false, markedBy: "code" };
    const judge = parseVerdict(run.verdicts.get(c.id)?.reply);
    const ana = judge.verdict === "correct" ? undefined : markFor(marks, c.id, run.manifest);
    const waiting = judge.verdict !== "correct" && !ana;
    return { id: c.id, kind: c.kind, title: c.question, code, allowed: allowed.has(c.id), judge, ana, waiting, markedBy: ana ? "code, the judge and Ana" : "code and the judge" };
  });
  const failing = cases.filter((c) => !c.code.pass);
  const notAllowed = failing.filter((c) => !c.allowed).map((c) => c.id);
  const codePassed = cases.length - failing.length;
  const codeOk = cases.length === threshold.of && codePassed >= threshold.pass && notAllowed.length === 0;
  const judgedCases = cases.filter((c) => c.judge);
  const judged = { correct: 0, incorrect: 0, unknown: 0 };
  for (const c of judgedCases) judged[c.judge!.verdict] += 1;
  const waiting = cases.filter((c) => c.waiting), anaFailed = cases.filter((c) => c.ana?.mark === "fail");
  return { run: run.manifest, cases, threshold, codePassed, codeOk, notAllowed, judged, waiting, anaFailed, agreement,
    green: codeOk && waiting.length === 0 && anaFailed.length === 0 };
}

/** The report: each case, pass or fail, and who marked it. No line gives a rate without its cases. */
export function formatReport(r: Report): string {
  const q = r.cases.filter((c) => c.kind === "question").length, x = r.cases.length - q;
  const out: string[] = [];
  const source = r.run.commit ? `the answers of commit ${r.run.commit}` : `the recorded run "${r.run.name}"`;
  out.push(`Suite: ${r.cases.length} cases (${q} questions, ${x} extractions), ${source}, 1 trial each`);
  for (const c of r.cases) {
    const code = c.code.pass ? "pass" : c.allowed ? "FAIL (a case the threshold allows)" : "FAIL";
    const judge = c.judge ? `, judge: ${c.judge.verdict}` : "";
    const ana = c.ana ? `, Ana: ${c.ana.mark}` : c.waiting ? ", waiting for Ana" : "";
    out.push(`  ${c.id}  ${c.kind === "question" ? "question  " : "extraction"}  code: ${code}${judge}${ana}  [marked by ${c.markedBy}]  ${c.title}`);
    for (const p of c.code.pass ? [] : c.code.problems) out.push(`        ${p}`);
    if (c.judge && c.judge.verdict !== "correct") out.push(`        the judge: ${c.judge.explanation}`);
  }
  const failing = r.cases.filter((c) => !c.code.pass);
  const named = failing.map((c) => `${c.id} (${c.title})${c.allowed ? ", allowed by the threshold file" : ", NOT allowed"}`).join("; ");
  out.push(`Checks by code:  ${r.codePassed} of ${r.cases.length} pass (threshold ${r.threshold.pass} of ${r.threshold.of}). Failing: ${named || "none"}`);
  if (r.cases.length !== r.threshold.of) out.push(`                 The set has ${r.cases.length} cases, and the threshold file says ${r.threshold.of}.`);
  const judgedCount = r.judged.correct + r.judged.incorrect + r.judged.unknown;
  if (judgedCount) {
    out.push(`Judge:           ${judgedCount} answers read. ${r.judged.correct} correct, ${r.judged.incorrect} incorrect, ${r.judged.unknown} unknown`);
    out.push(r.agreement
      ? `Judge ${`agreed with Ana on ${r.agreement.agreed} of her ${r.agreement.answers} held-out answers: ${r.agreement.passes.agreed} of ${r.agreement.passes.of} passes, ${r.agreement.fails.agreed} of ${r.agreement.fails.of} fails`} (judge ${r.agreement.judge_model}, rubric at ${r.agreement.rubric_commit})`
      : "Judge's agreement with Ana on her held-out answers: not measured yet. Do not trust a judge number above until it is.");
    out.push(`Waiting for Ana: ${r.waiting.length} answer(s)${r.waiting.length ? ": " + r.waiting.map((c) => `${c.id} ("${c.title}")`).join("; ") : ""}`);
    if (r.anaFailed.length) out.push(`Marked fail by Ana: ${r.anaFailed.map((c) => `${c.id} ("${c.title}")`).join("; ")}`);
  } else out.push("Judge:           not run on these answers");
  const why = [!r.codeOk && "the checks by code are below the threshold, or a case it does not name failed",
    r.waiting.length > 0 && "an answer waits for Ana's mark", r.anaFailed.length > 0 && "Ana marked an answer fail"].filter(Boolean);
  out.push(`Result:          ${r.green ? "GREEN" : `RED: ${why.join("; ")}`}`);
  return out.join("\n");
}

/** The held-out agreement, as `npm run judge -- measure` stored it, or null when it was never measured. */
export function loadAgreement(root = "."): HeldOutAgreement | null {
  const file = `${root}/${AGREEMENT_FILE}`;
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as HeldOutAgreement) : null;
}
