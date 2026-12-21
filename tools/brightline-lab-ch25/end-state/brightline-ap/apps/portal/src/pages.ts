// The portal's pages. Everything from a session, a person or a company is written with asText(), so it shows
// as plain text and never runs (23.12). No page has a script of its own: the content security policy allows
// only the portal's own script files, and the portal has none.
import { asText } from "./security.ts";
import type { SignedIn } from "./cookies.ts";
import type { ExtractionRow, ReportRow, RunRow } from "./store.ts";

export const NO_CITATION = "No policy line cited. Check with the AP lead before acting on it.";
export const DID_NOT_FINISH = "The run did not finish.";

const page = (title: string, body: string, status = 200) =>
  new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${asText(title)}</title></head><body>
<h1>AP worker, powered by Claude</h1>
${body}
</body></html>
`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

export const signedOutPage = () => page("AP portal", `<p>Sign in to ask the AP worker about your company's invoices.</p><p><a href="/sign-in">Sign in</a></p>`);

function reportBlock(r: ReportRow): string {
  const heading = r.status === "posted" ? `Morning triage, ${r.ny_date}` : `Morning triage, ${r.ny_date}: needs review by the AP expert, not done`;
  const failures = (JSON.parse(r.failures) as string[]).map((f) => `<li>${asText(f)}</li>`).join("");
  return `<section><h3>${asText(heading)}</h3><p>${asText(r.made_with)}</p>${failures ? `<ul>${failures}</ul>` : ""}<pre>${asText(JSON.stringify(JSON.parse(r.report ?? "null"), null, 2))}</pre></section>`;
}

const RUN_WORDS: Partial<Record<RunRow["outcome"], string>> = {
  not_started: "the run never started",
  failed: "the run failed and nothing was posted",
};

/** The extraction step's results for one morning (Lab 24), with the count by gate (Lab 25, Task 4): how many
 *  answers passed all three gates, and how many each gate stopped, with each stopped invoice's reason beside
 *  it for the AP expert. A row holds one gate, the first that stopped it, so every invoice is in exactly one
 *  line. A needs_review is never shown as done. */
function extractionBlock(rows: ExtractionRow[]): string {
  if (!rows.length) return "";
  const held = rows.filter((r) => r.status === "needs_review");
  const heading = `Invoices read before the triage, ${rows[0].ny_date}: ${rows.length} read, ${held.length} ${held.length === 1 ? "needs" : "need"} review by the AP expert${held.length ? ", not done" : ""}`;
  const line = (label: string, list: ExtractionRow[]) =>
    `<li>${asText(`${label}: ${list.length}`)}${list.length && label !== "Passed all three gates" ? `<ul>${list.map((r) => `<li>${asText(`${r.invoice_ref}: ${r.reason}`)}</li>`).join("")}</ul>` : ""}</li>`;
  const gates = ["stop reason", "schema", "values"];
  const other = held.filter((r) => !gates.includes(r.gate));
  return `<section><h3>${asText(heading)}</h3><ul>${line("Passed all three gates", rows.filter((r) => r.status === "ok"))}${
    gates.map((g) => line(`Stopped at the gate "${g}"`, held.filter((r) => r.gate === g))).join("")}${
    other.length ? line("Stopped before the gates (the call itself failed)", other) : ""}</ul></section>`;
}

export function homePage(who: SignedIn, reports: ReportRow[], runs: RunRow[], extractions: ExtractionRow[] = []): Response {
  const notices = runs.filter((r) => RUN_WORDS[r.outcome]).map((r) => `<li>Morning triage, ${asText(r.ny_date)}: ${RUN_WORDS[r.outcome]} (${asText(r.detail)}).</li>`).join("");
  return page("AP portal", `<p>Signed in as ${asText(who.name)}, for ${asText(who.company)}.</p>
<form method="post" action="/question">
<input type="hidden" name="form_token" value="${asText(who.form)}">
<label>Your question <input type="text" name="question" size="80" maxlength="2000" required></label>
<button type="submit">Ask</button>
</form>
<h2>Morning triage</h2>
${notices ? `<ul>${notices}</ul>` : ""}
${extractionBlock(extractions)}
${reports.map(reportBlock).join("\n") || "<p>No report yet.</p>"}`);
}

export type Answer = { sessionId: string; text: string; label?: string; waitingOn?: string[] };

export function answerPage(who: SignedIn, question: string, a: Answer): Response {
  const confirm = (a.waitingOn ?? []).map((id) => `<form method="post" action="/sessions/${asText(a.sessionId)}/confirmation">
<input type="hidden" name="form_token" value="${asText(who.form)}"><input type="hidden" name="tool_use_id" value="${asText(id)}">
<p>The worker is waiting for your answer on a tool call.</p>
<button type="submit" name="result" value="allow">Allow</button> <button type="submit" name="result" value="deny">Deny</button>
</form>`).join("");
  return page("AP portal: answer", `<p>You asked: ${asText(question)}</p>
${a.label ? `<p><strong>${asText(a.label)}</strong></p>` : ""}
<pre>${asText(a.text)}</pre>
${confirm}
<p><a href="/">Ask another question</a></p>`);
}

export const signInAgainPage = () =>
  page("AP portal: sign in again", `<p>Your sign-in for the AP connector has ended. Sign in again, and then ask your question once more.</p><p><a href="/sign-in">Sign in again</a></p>`, 200);

export const notFound = () => new Response("Not found.\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
export const refused = (why: string, status = 403) => new Response(`${why}\n`, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
