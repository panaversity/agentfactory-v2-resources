// The morning triage's check (Lab 23, Task 18; 23.16). Plain code, with no model call.
//
// Given one session's events, it compares the worker's report with what the session's own tools returned,
// which the platform recorded and the model did not write. It returns the failures in plain words, and an
// empty list means the report passed. Four things fail a report:
//   1. it does not match docs/triage-report.schema.json
//   2. an invoice list_open_invoices returned has no decision, or more than one
//   3. a citation was not returned by search_policy in this session
//   4. its total differs from the tool results' amounts, added up here, over every page
//
// It imports nothing from Node, so the portal's Worker can use it. Events come in the shapes of the pinned
// SDK's types (BetaManagedAgentsSessionEvent): this file reads only the fields named below.
import { TRIAGE_REPORT_SCHEMA } from "./triage-report-schema.ts";

/** Any session event. Only `type` is needed by every event. */
export type SessionEvent = { type: string; [field: string]: unknown };

export type TriageDecision = { invoice: string; decision: string; citation: string };
export type TriageReport = { decisions: TriageDecision[]; total_cents: number; notes?: string[] };

type Passage = { file: string; line: number; line_end: number };
type TextBlock = { type: string; text?: string };

/** What the session's connector calls returned: every open invoice on every page, and every policy passage. */
export function toolResults(events: readonly SessionEvent[]): { invoices: Map<string, number>; passages: Passage[] } {
  const toolOf = new Map<string, string>();
  for (const e of events) if (e.type === "agent.mcp_tool_use") toolOf.set(String(e.id), String(e.name));
  const invoices = new Map<string, number>();
  const passages: Passage[] = [];
  for (const e of events) {
    if (e.type !== "agent.mcp_tool_result" || e.is_error) continue;
    const tool = toolOf.get(String(e.mcp_tool_use_id));
    const text = ((e.content ?? []) as TextBlock[]).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    let value: Record<string, unknown>;
    try { value = JSON.parse(text); } catch { continue; }
    if (tool === "list_open_invoices") {
      // One page holds at most 10 invoices, so every page of the session is added in, each invoice once.
      for (const row of (value.invoices ?? []) as { invoice_number: string; amount_cents: number }[])
        invoices.set(row.invoice_number, row.amount_cents);
    } else if (tool === "search_policy") {
      for (const p of (value.passages ?? []) as { file: string; line: number; line_end?: number }[])
        passages.push({ file: p.file, line: p.line, line_end: p.line_end ?? p.line });
    }
  }
  return { invoices, passages };
}

/** The report in the worker's last message: the last ```json block, or else the text from its first { to its last }. */
export function readReport(events: readonly SessionEvent[]): unknown {
  const last = events.filter((e) => e.type === "agent.message").at(-1);
  if (!last) return undefined;
  const text = ((last.content ?? []) as TextBlock[]).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n");
  const fenced = [...text.matchAll(/```json\s*\n([\s\S]*?)```/g)].at(-1)?.[1];
  const open = text.indexOf("{"), close = text.lastIndexOf("}");
  const candidate = fenced ?? (open >= 0 && close > open ? text.slice(open, close + 1) : undefined);
  if (candidate === undefined) return undefined;
  try { return JSON.parse(candidate); } catch { return undefined; }
}

type Schema = {
  type?: string; required?: readonly string[]; additionalProperties?: boolean; properties?: Record<string, Schema>;
  items?: Schema; enum?: readonly string[]; pattern?: string; minimum?: number;
};

/** A report against the schema: only the keywords docs/triage-report.schema.json uses. */
export function schemaFailures(value: unknown, schema: Schema = TRIAGE_REPORT_SCHEMA, at = "the report"): string[] {
  const out: string[] = [];
  const isObject = typeof value === "object" && value !== null && !Array.isArray(value);
  if (schema.type === "object") {
    if (!isObject) return [`${at} must be an object.`];
    const v = value as Record<string, unknown>;
    for (const k of schema.required ?? []) if (!(k in v)) out.push(`${at} has no "${k}".`);
    for (const [k, child] of Object.entries(v)) {
      const s = schema.properties?.[k];
      if (!s) { if (schema.additionalProperties === false) out.push(`${at} has a field the schema does not name: "${k}".`); }
      else out.push(...schemaFailures(child, s, `${at === "the report" ? "" : `${at}, `}"${k}"`));
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value)) return [`${at} must be a list.`];
    value.forEach((item, i) => out.push(...schemaFailures(item, schema.items ?? {}, `${at}, entry ${i + 1}`)));
  } else if (schema.type === "string") {
    if (typeof value !== "string") return [`${at} must be text.`];
    if (schema.enum && !schema.enum.includes(value)) out.push(`${at} must be one of ${schema.enum.join(", ")}. Got "${value}".`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) out.push(`${at} is not written as the schema asks. Got "${value}".`);
  } else if (schema.type === "integer") {
    if (typeof value !== "number" || !Number.isInteger(value)) return [`${at} must be a whole number.`];
    if (schema.minimum !== undefined && value < schema.minimum) out.push(`${at} must be ${schema.minimum} or more.`);
  }
  return out;
}

const baseName = (file: string) => file.split("/").at(-1) ?? file;

/** True when `citation`, written file.md:N with or without the file's folder, names a line search_policy returned. */
export function wasReturned(citation: string, passages: readonly Passage[]): boolean {
  const m = citation.match(/^(.*\.md):(\d+)$/);
  if (!m) return false;
  const line = Number(m[2]);
  return passages.some((p) => baseName(p.file) === baseName(m[1]) && line >= p.line && line <= p.line_end);
}

/** The check. An empty list means the report may be posted. */
export function checkTriage(events: readonly SessionEvent[]): string[] {
  const report = readReport(events);
  if (report === undefined) return ["The last message holds no report as JSON. End with the report as JSON that matches the schema."];
  const shape = schemaFailures(report);
  if (shape.length) return shape.map((f) => `The report does not match the schema: ${f}`);
  const { decisions, total_cents } = report as TriageReport;
  const { invoices, passages } = toolResults(events);
  const failures: string[] = [];
  for (const number of invoices.keys()) {
    const n = decisions.filter((d) => d.invoice === number).length;
    if (n === 0) failures.push(`${number} has no decision. Add one, with its policy line.`);
    if (n > 1) failures.push(`${number} has ${n} decisions. Give it exactly one.`);
  }
  for (const d of decisions)
    if (!wasReturned(d.citation, passages))
      failures.push(`The citation ${d.citation} for ${d.invoice} was not returned by search_policy in this session. Cite a line it returned.`);
  let sum = 0;
  for (const cents of invoices.values()) sum += cents;
  if (total_cents !== sum)
    failures.push(`The total is ${total_cents} cents, but the ${invoices.size} open invoices in the tool results add up to ${sum} cents.`);
  return failures;
}

/** The message sent back to the same session when the check fails (23.16): the failures themselves, never "try again". */
export function feedbackMessage(failures: readonly string[]): string {
  return ["The report did not pass the check:", ...failures.map((f) => `- ${f}`), "Fix only these, and end with the whole report as JSON again."].join("\n");
}

// ---------------------------------------------------------------------------------------------------------
// The review's check (Lab 26, Task 1; 26.1). Plain code, with no model call, as the triage's check is.
//
// A review is the month-end answer: one entry for each open invoice, with a decision, "problem" or "ok",
// and a reason. Dave Kowalski's rule is that every problem carries its own policy line. The portal's older
// check, citesPolicyLine(), asks only whether one citation is somewhere in the answer.
// Given one run's events, three things fail a review:
//   1. an invoice list_open_invoices returned has no entry
//   2. an invoice the review calls a problem has no policy line written (file.md:N)
//   3. a policy line in an entry was not returned by search_policy in that run
// ---------------------------------------------------------------------------------------------------------
export type ReviewEntry = { invoice: string; decision: string; reason: string };
export type ReviewRow = { invoice: string; decision: string; pass: boolean; failure: string };

/** The review in the worker's last message: {"review": [{"invoice", "decision", "reason"}]}. */
export function readReview(events: readonly SessionEvent[]): ReviewEntry[] | undefined {
  const value = readReport(events) as { review?: unknown } | undefined;
  if (!value || !Array.isArray(value.review)) return undefined;
  return value.review.map((e) => {
    const entry = (e ?? {}) as Record<string, unknown>;
    return { invoice: String(entry.invoice ?? ""), decision: String(entry.decision ?? ""), reason: String(entry.reason ?? "") };
  });
}

/** The policy lines written in a text as (file.md:N), with or without the file's folder. */
export const policyLinesIn = (text: string): string[] =>
  [...text.matchAll(/\(((?:[a-z0-9_-]+\/)*[a-z0-9-]+\.md:\d+)\)/gi)].map((m) => m[1]);

/** One row for each open invoice, in the order of the review, then any invoice the review left out. */
export function reviewRows(events: readonly SessionEvent[]): ReviewRow[] | undefined {
  const review = readReview(events);
  if (review === undefined) return undefined;
  const { invoices, passages } = toolResults(events);
  const rows: ReviewRow[] = [];
  for (const e of review) {
    const found: string[] = [];
    const lines = policyLinesIn(e.reason);
    if (e.decision.trim().toLowerCase() === "problem" && lines.length === 0)
      found.push("it is called a problem, and its reason has no policy line written (file.md:N)");
    for (const line of lines)
      if (!wasReturned(line, passages)) found.push(`its policy line ${line} was not returned by search_policy in this run`);
    rows.push({ invoice: e.invoice, decision: e.decision, pass: found.length === 0, failure: found.length ? `${e.invoice}: ${found.join(", and ")}.` : "" });
  }
  for (const number of invoices.keys())
    if (!review.some((e) => e.invoice === number))
      rows.push({ invoice: number, decision: "", pass: false, failure: `${number}: it is an open invoice, and the review has no entry for it.` });
  return rows;
}

/** The review's check. An empty list means every open invoice passed. One line for each invoice that failed. */
export function checkReview(events: readonly SessionEvent[]): string[] {
  const rows = reviewRows(events);
  if (rows === undefined) return ["The last message holds no review as JSON. End with the review as one JSON block."];
  return rows.filter((r) => !r.pass).map((r) => r.failure);
}
