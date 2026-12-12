// npm run reference: the First Reference Worker in one command (Lab 37, Task 7).
// 1. Every test from Labs 33 to 37.  2. One recorded month for Acme, then dreaming, evaluation,
// three canaries and a rollback (the learning report).  3. The contribution report.
// Then it writes docs/reference-worker.md. It changes no behaviour and needs no API key.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const LAB = {   // which lab first shipped each test file
  "failure.test.ts": 33, "golden.test.ts": 33, "batch.test.ts": 33,
  "coordinator.test.ts": 34, "events.test.ts": 34, "handoff.test.ts": 34, "reconcile.test.ts": 34,
  "platform.test.ts": 35, "router.test.ts": 35, "routing.test.ts": 35, "tenants.test.ts": 35,
  "budget.test.ts": 36, "dreaming.test.ts": 36, "evolution.test.ts": 36, "learning-report.test.ts": 36,
  "memory.test.ts": 36, "tool.test.ts": 36,
  "statement.test.ts": 37, "contribution-report.test.ts": 37,
};

const run = (args) => {
  const r = spawnSync("npx", ["vitest", "run", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status ?? 1, out: (r.stdout ?? "") + (r.stderr ?? "") };
};
/** The JSON object a report test prints: from a line that is just "{" to the next line that is just "}". */
const printed = (out) => {
  const lines = out.split("\n"), i = lines.indexOf("{"), j = lines.indexOf("}", i);
  if (i < 0 || j < 0) throw new Error("the report printed no JSON");
  return JSON.parse(lines.slice(i, j + 1).join("\n"));
};

mkdirSync(".lab", { recursive: true });
console.log("1/3 every test from Labs 33 to 37 ...");
const all = run(["--reporter=json", "--outputFile=.lab/tests.json"]);
const results = JSON.parse(readFileSync(".lab/tests.json", "utf8"));
const byLab = {};
for (const f of results.testResults) {
  const name = f.name.split("/").pop(), lab = LAB[name] ?? "?";
  const t = (byLab[lab] ??= { files: 0, passed: 0, failed: 0 });
  t.files++;
  for (const a of f.assertionResults) a.status === "passed" ? t.passed++ : t.failed++;
}
console.log("2/3 a recorded month, dreaming, evaluation, canaries and a rollback ...");
const learning = run(["tests/learning-report.test.ts", "--disableConsoleIntercept"]);
console.log("3/3 the contribution report ...");
const money = run(["tests/contribution-report.test.ts", "--disableConsoleIntercept"]);
const ok = all.code === 0 && learning.code === 0 && money.code === 0;

const L = learning.code === 0 ? printed(learning.out) : null;
const M = money.code === 0 ? printed(money.out) : null;
const pct = (x) => `${Math.round(x * 1000) / 10}%`;
const $ = (x) => `$${x.toFixed(2)}`;
const total = Object.values(byLab).reduce((s, t) => ({ passed: s.passed + t.passed, failed: s.failed + t.failed }), { passed: 0, failed: 0 });

let md = `# The First Reference Worker

Written by \`npm run reference\` on ${new Date().toISOString().slice(0, 10)}. Synthetic data, recorded model answers, Wrangler's local runtime. ${ok ? "Every step passed." : "**Something failed: read the output above before you use these numbers.**"}

## 1. Every test from Labs 33 to 37

| Lab | Test files | Passed | Failed |
| --- | --- | --- | --- |
${Object.entries(byLab).sort().map(([lab, t]) => `| ${lab} | ${t.files} | ${t.passed} | ${t.failed} |`).join("\n")}
| **All** | | **${total.passed}** | **${total.failed}** |

Each test is counted under the lab that first shipped it. The deletion proof is the Lab 35 test "Step 8: delete one conversation everywhere".
`;
if (L) md += `
## 2. One month, one improvement, one rollback (Acme)

Canaries, in order: ${L.canaries.join(", ")}. Active release at the end: \`${L.active}\`.

| | Before | After |
| --- | --- | --- |
| Verified autonomy rate | ${pct(L.before.verifiedAutonomyRate)} | ${pct(L.after.verifiedAutonomyRate)} |
| Review minutes | ${L.before.reviewMinutes} | ${L.after.reviewMinutes} |
| Critical errors | ${L.before.criticalErrors} | ${L.after.criticalErrors} |
| Cost per assignment (models) | $${L.before.costPerAssignmentUsd} | $${L.after.costPerAssignmentUsd} |
`;
if (M) {
  const s = M["ap-acme"].statement, d = s.doingTheWork, f = M["ap-acme"].priceFloor;
  md += `
## 3. The month's statement (Acme)

| Line | Amount |
| --- | --- |
| Revenue | ${$(s.revenueUsd)} |
| Models | ${$(d.modelsUsd)} |
| Runtime | ${$(d.runtimeUsd)} |
| Processes | ${$(d.processesUsd)} |
| People reviewing | ${$(d.reviewUsd)} |
| Other running costs | ${$(d.otherUsd)} |
| **Contribution I** | **${$(s.contributionIUsd)}** |
| Learning | ${$(s.learningUsd)} |
| **Contribution II** | **${$(s.contributionIIUsd)}** (${s.marginPct}%) |

Cost per accepted invoice ${$(s.costPerAcceptedUsd)}. Price floor ${$(f.at50)} at a 50% margin, ${$(f.at70)} at 70%.
Reconciliation with the sample bill: ${M.reconciliation.lines.map((l) => `${l.provider} ${l.differencePct}%`).join(", ")}${M.reconciliation.warnings.length ? `. Warnings: ${M.reconciliation.warnings.join("; ")}` : ", no warnings"}.
Findings: ${s.findings.join("; ") || "none"}.
`;
}
md += `
## 4. Known limits

- One role (AP), synthetic data, recorded model answers.
- Static routing: a person sets the routes from golden-set scores.
- Every improvement is approved by a person. The learning loop never changes code.
- No learning across companies.
- Pi Durable is experimental: pinned to \`agents\` 0.35.0 and Pi Durable 1.8.0.
- Tested on Wrangler's local runtime only. The database is a local stand-in that imitates Postgres roles; memories are ranked in code, not by pgvector.
- The deletion proof cannot reach AI Gateway logs or the providers' own logs.

## 5. What did not fit together

These are findings from building the reference, not bugs left in it.

1. **Two tables called \`releases\`.** Lab 33 has one for the worker's code versions; Lab 36 needed one for learned changes. The learned one became \`release_manifests\`.
2. **Deletion had to learn about learning.** Lab 35's deletion proof did not know about Lab 36's experience records, or about memories and candidates that cite a deleted conversation as evidence. Both are now in the deletion list.
3. **Two meanings of \`kind\` on a usage row.** Lab 36 writes \`work\` or \`learning\`. The statement needs model, runtime, process, review, other or learning. So the statement reads Lab 37's recorded month, not the worker's own usage table. The fix: write the statement's kinds from the start.
4. **Review minutes disagree.** Lab 36's recorded month logs about 900 review minutes (corrections included), which at $12 an hour is more than the revenue. Lab 37 uses the paper's policy: 10% sampled, 3 minutes each. A real client needs one source of truth for people's time.
5. **The router is not in the Workflow's model step.** Conversations route by activity; month-end reconciliation still calls one fixed model.
6. **The release does not build the tool list.** A typed tool becomes active in the release, but the conversation's tool list is still written in code.
7. **One model registry for everyone.** Adding a model for one activity (Lab 35's port) moved other routes too. New models now start on probation.
`;
mkdirSync("docs", { recursive: true });
writeFileSync("docs/reference-worker.md", md);
console.log(`${ok ? "All green." : "FAILED."} ${total.passed} tests passed, ${total.failed} failed. Wrote docs/reference-worker.md`);
if (!ok) { console.log(all.out.slice(-3000)); process.exit(1); }
