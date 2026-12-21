// npm run judge -- calibrate       the judge on the 30 calibration answers, beside Ana's marks: a table, and every disagreement
// npm run judge -- measure         once, when the person says "measure": the judge on the 10 held-out answers.
//                                  Prints the agreement as counts, and stores it in eval/judge-agreement.json
//   --replies <folder>             where the judge's recorded replies are (default: tests/fixtures/judge/calibration,
//                                  or tests/fixtures/judge/held-out for measure). One file an answer: <case>--<run>.json
//
// On replay this reads the judge's recorded replies, which were made under the kit's own first rubric, and it
// says so. It calls no model. It reads data/golden/split.yaml, and for `calibrate` it never opens a held-out answer.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { parse } from "yaml";
import { loadGolden } from "../src/eval/golden.ts";
import { agreement, agreementLine, JUDGE_CONFIG_FILE, parseVerdict, RUBRIC_FILE, type MarkedAnswer } from "../src/eval/judge.ts";
import { AGREEMENT_FILE } from "../src/eval/run.ts";

const args = process.argv.slice(2);
const mode = args[0];
if (mode !== "calibrate" && mode !== "measure") { console.error("usage: npm run judge -- calibrate | measure [--replies <folder>]"); process.exit(1); }
const SPLIT = "data/golden/split.yaml";
if (!existsSync(SPLIT)) { console.error(`stopped: ${SPLIT} does not exist. Split Ana's marked answers, and commit the split, before any rubric (Task 3, step 1).`); process.exit(2); }
const split = parse(readFileSync(SPLIT, "utf8")) as { calibrate: string[]; held_out: string[] };
const side = new Set(mode === "calibrate" ? split.calibrate : split.held_out);
const replies = args.includes("--replies") ? args[args.indexOf("--replies") + 1] : `tests/fixtures/judge/${mode === "calibrate" ? "calibration" : "held-out"}`;
if (!existsSync(`${replies}/manifest.json`)) { console.error(`The judge has nothing to replay: ${replies} holds no recorded replies yet.`); process.exit(2); }
const manifest = JSON.parse(readFileSync(`${replies}/manifest.json`, "utf8")) as { judge_model: string; rubric: string };

const { marks } = loadGolden();
const marked: (MarkedAnswer & { commit: string })[] = marks.filter((m) => side.has(m.case)).map((m) => ({ case: m.case, mark: m.mark, failure: m.failure, commit: m.commit }));
const verdicts = marked.map((m) => {
  const file = `${replies}/${m.case}--${m.commit}.json`;
  return parseVerdict(existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { reply: string }).reply : undefined);
});
const a = agreement(marked, verdicts);
console.log(`Judge: ${manifest.judge_model}, under ${manifest.rubric}. ${mode === "calibrate" ? "Calibration" : "Held-out"} answers: ${marked.length}`);
marked.forEach((m, i) => console.log(`  ${m.case} (${m.commit})  Ana: ${m.mark}${m.mark === "fail" ? ` (${m.failure})` : ""}  judge: ${verdicts[i].verdict}${a.disagreements.some((d) => d.case === m.case && d.verdict === verdicts[i]) ? `  DISAGREE: ${verdicts[i].explanation}` : ""}`));
console.log(agreementLine(a).replace("held-out", mode === "calibrate" ? "calibration" : "held-out"));
for (const [name, n] of Object.entries(a.byFailure)) console.log(`  ${name}: caught ${n.agreed} of ${n.of} of her fails`);
if (mode === "measure") {
  const rubricCommit = spawnSync("git", ["log", "-1", "--format=%h", "--", RUBRIC_FILE], { encoding: "utf8" }).stdout.trim() || "not committed";
  const model = (JSON.parse(readFileSync(JUDGE_CONFIG_FILE, "utf8")) as { model: string }).model;
  writeFileSync(AGREEMENT_FILE, JSON.stringify({ judge_model: manifest.judge_model ?? model, rubric_commit: rubricCommit, answers: a.answers, agreed: a.agreed, passes: a.passes, fails: a.fails, by_failure: a.byFailure }, null, 2) + "\n");
  console.log(`stored: ${AGREEMENT_FILE}. The 10 held-out answers are now used: a later change to the rubric needs new ones from Ana.`);
}
