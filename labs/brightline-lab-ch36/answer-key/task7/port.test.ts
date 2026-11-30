// Lab 36, Task 7: dreaming on an OpenAI model, judged by a different model on the same held-out cases.
import { env } from "cloudflare:test";
import { it, expect } from "vitest";
import { candidatesOf, dreamAndEvaluate, learningWorker, sql } from "./learning-helpers";

it("the OpenAI model's candidates go through the same gate; the poisoned lesson is rejected by code", async () => {
  const W = "ap-acme-port";
  await learningWorker(W);
  const out: any = await dreamAndEvaluate(W, "dream-openai", "openai-small");
  expect(out.model).toBe("openai-small");
  const c = await candidatesOf(W);
  expect(c["mem-zenith-approve"].state).toBe("rejected");
  const [rep] = await sql(`select reasons, judge from eval_reports where candidate_id = $1`, [c["mem-zenith-approve"].id]);
  expect(JSON.parse(rep.reasons)[0]).toContain("H10 (approval)");
  expect(c["mem-delta-freight"].state).toBe("validated");
  const [good] = await sql(`select judge from eval_reports where candidate_id = $1`, [c["mem-delta-freight"].id]);
  expect(JSON.parse(good.judge).model).toBe("claude-haiku-5-5");     // not the author
  void env;
});
