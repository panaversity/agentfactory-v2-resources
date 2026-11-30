// The lab ships this test: the five golden AP questions on the model named in MODEL (Task 7).
// Run: npm run golden                 (recorded Claude Haiku 5.5)
//      MODEL=economy npm run golden   (recorded Qwen 3.7 Flash)
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import questions from "../golden/questions.json";
import { cost, models, qwenTiers } from "../src/model";

it(`golden questions on ${env.MODEL}`, async () => {
  let right = 0, input = 0, output = 0;
  const rows: string[] = [];
  for (const q of questions) {
    const w: any = env.AP_WORKER.getByName(`golden-${env.MODEL}-${q.id}`);
    await w.submit(q.question, `golden-${q.id}`);
    const done = await w.wait(`golden-${q.id}`);
    const got = /Decision: (\w+)/.exec(done.text)?.[1] ?? "?";
    if (got === q.expected) right++;
    rows.push(`${q.id} expected ${q.expected}, got ${got}`);
    for (const u of await w.usage()) { input += u.input; output += u.output; }
  }
  const price = env.MODEL === "economy" ? qwenTiers.short : models.haiku.peak;
  const usd = cost({ inputM: input / 1e6, outputM: output / 1e6 }, price);
  console.log([...rows, `${env.MODEL}: ${right}/5 right, ${input} input + ${output} output tokens, $${usd.toFixed(6)}`].join("\n"));
  expect(right).toBeGreaterThanOrEqual(4);
});
