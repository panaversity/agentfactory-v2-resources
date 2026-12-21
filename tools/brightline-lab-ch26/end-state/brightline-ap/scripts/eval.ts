// npm run eval                         the suite on replay: the recorded answers in tests/fixtures/eval, no model, no key
// npm run eval -- --run <folder>       the suite on another run folder, such as eval/runs/<commit> or tests/fixtures/broken-prompt/broken
// npm run eval -- --no-judge           the checks by code alone
// npm run eval -- --live               calls the models (it asks first in your agent), stores the answers in
//                                      eval/runs/<commit>, then marks them. Each worker session has a budget of 10 cents.
//
// It prints the report: each case, pass or fail, and who marked it. It exits 0 when the suite is green, 1 when
// it is red, and 2 when the run folder holds no recorded run yet.
import { spawnSync } from "node:child_process";
import { loadGolden } from "../src/eval/golden.ts";
import { formatReport, loadAgreement, loadExtractChecks, loadRun, NotRecorded, REPLAY_DIR, runSuite } from "../src/eval/run.ts";

const args = process.argv.slice(2);
const value = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
let dir = value("run") ?? REPLAY_DIR;

if (args.includes("--live")) {
  const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).stdout.trim();
  const dirty = spawnSync("git", ["status", "--porcelain", "--untracked-files=no"], { encoding: "utf8" }).stdout.trim();
  if (!commit || dirty) { console.error("stopped: commit your change first. A live run's answers are stored by the commit they were made at."); process.exit(1); }
  dir = `eval/runs/${commit}`;
  const live = spawnSync("npx", ["tsx", "scripts/eval-live.ts", "--out", dir, "--commit", commit], { stdio: "inherit" });
  if (live.status !== 0) process.exit(live.status ?? 1);
}

try {
  const golden = loadGolden();
  const report = runSuite(golden, golden.threshold, golden.marks, loadRun(dir), loadAgreement(), !args.includes("--no-judge"), loadExtractChecks());
  console.log(formatReport(report));
  process.exit(report.green ? 0 : 1);
} catch (error) {
  if (!(error instanceof NotRecorded)) throw error;
  console.error(`The suite has nothing to mark: ${error.message}`);
  console.error("Replay needs a recorded run. Until the lab's recordings are in, run the suite's own tests instead: npm run test:eval.");
  process.exit(2);
}
