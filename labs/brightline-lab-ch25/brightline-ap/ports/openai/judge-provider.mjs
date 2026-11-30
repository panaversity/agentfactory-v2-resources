// The port's judge, for Promptfoo's `llm-rubric` (Lab 24, Task 7).
// Its model is named in promptfooconfig.yaml, and this file refuses to start with none, or with the model
// that wrote the answers. On replay, the default, it returns the judge's recorded reply for the case, from
// tests/fixtures/openai/verdicts/. Live (BRIGHTLINE_LIVE=1) it makes one Responses API call with that model.
import { existsSync, readFileSync } from "node:fs";
import OpenAI from "openai";

const DIR = "tests/fixtures/openai";

export default class JudgeProvider {
  constructor(options = {}) {
    this.model = options.config?.model;
    const worker = JSON.parse(readFileSync("src/sdk/config.json", "utf8")).models.openai;
    if (!this.model || this.model.startsWith("REPLACE-")) throw new Error("The judge's model is not set. Name one in ports/openai/promptfooconfig.yaml.");
    if (this.model === worker) throw new Error(`The judge's model is the model that answers, ${worker}. Name a different one.`);
  }
  id() { return `brightline-judge:${this.model}`; }
  async callApi(prompt, context) {
    if (process.env.BRIGHTLINE_LIVE === "1") {
      const response = await new OpenAI().responses.create({ model: this.model, input: prompt, store: false });
      return { output: response.output_text };
    }
    const id = context?.vars?.case;
    const file = `${DIR}/verdicts/${id}.json`;
    if (!existsSync(file)) return { error: `No judge reply is recorded for ${id} in ${DIR}/verdicts/.` };
    return { output: JSON.parse(readFileSync(file, "utf8")).reply };
  }
}
