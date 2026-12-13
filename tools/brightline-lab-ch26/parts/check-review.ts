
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
