// The answers Promptfoo marks (Lab 24, Task 7).
// On replay, the default: the recorded answers in tests/fixtures/openai/, with no key and no model call.
// TODO(run): that folder holds no recorded answer yet, so every case comes back as an error that says so.
// Live (BRIGHTLINE_LIVE=1) is not built into this provider: record a run first, with
// `npx tsx scripts/eval-live.ts --sdk openai --out tests/fixtures/openai --no-judge`, and replay it.
import { existsSync, readFileSync } from "node:fs";

const DIR = "tests/fixtures/openai";

export default class AnswerProvider {
  id() { return "brightline-openai-worker"; }
  async callApi(_prompt, context) {
    const { case: id, kind } = context.vars;
    const manifest = `${DIR}/manifest.json`;
    if (!existsSync(manifest) || JSON.parse(readFileSync(manifest, "utf8")).recorded !== true)
      return { error: `${DIR} holds no recorded run yet, so there is no answer for ${id} to mark.` };
    const file = `${DIR}/${kind === "extraction" ? "extractions" : "answers"}/${id}.json`;
    if (!existsSync(file)) return { error: `No answer is recorded for ${id}.` };
    const recorded = JSON.parse(readFileSync(file, "utf8"));
    return { output: kind === "extraction" ? recorded.reply : recorded.answer };
  }
}
