// The suite's live run (Lab 24). It calls the models, and stores what came back as a run folder, in the shape
// tests/fixtures/eval/README.md gives. scripts/eval.ts then marks that folder as it marks a replay.
//
//   npx tsx scripts/eval-live.ts --out eval/runs/<commit> --commit <commit>
//     --name <name>            the run's name in its manifest (default: live)
//     --instructions <file>    the worker's instructions (default: the body of agents/ap-worker.md)
//     --cases q01,x03          only these cases
//     --no-judge               stop after the answers
//     --judge-only             read the answers already in --out, and add the judge's verdicts
//     --first-prompt <file>    Lab 25: read the invoices the way Lab 24 left the step, with this prompt file (version
//                              1 or 2, or the broad rewrite): one request an invoice, JSON asked for in the prompt.
//                              Without it, the extraction runs under the schema the API holds, through the gates:
//                              two requests an invoice, and the whole exchange is stored as `responses`
//     --sdk openai             Task 7's port: the worker's OpenAI version (src/sdk/openai-agent.ts) answers, and one
//                              Responses API call reads each invoice. Use it with --no-judge: Promptfoo runs that judge
//
// Three kinds of call, and no other: one extraction for each invoice (src/extract/extract-invoice.ts),
// one worker session for each question, and one judge call for each answer (src/eval/judge.ts).
// The worker here is Lab 22's SDK worker (src/sdk/claude-agent.ts) on the connector in .secrets/connector.env,
// with the hosted worker's instructions and a budget of 10 cents a session. It is not the hosted worker.
// Keys come from .secrets/, read here and never printed. Run it only when the person has said yes.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { loadGolden, type ExtractionCase, type QuestionCase, type QuestionLabel } from "../src/eval/golden.ts";
import { JUDGE_CONFIG_FILE, judgeAnswer, judgeModel, RUBRIC_FILE } from "../src/eval/judge.ts";
import { loadExtractChecks } from "../src/eval/run.ts";
import { checkReply, EXTRACT_PROMPT_FILE, extractInvoice, firstExtractionRequest, type MessagesClient } from "../src/extract/extract-invoice.ts";
import OpenAI from "openai";
import { responsesAsMessages, type ResponsesClient } from "../ports/openai/extract/extract.ts";
import { claudeOptions } from "../src/sdk/claude-agent.js";
import { askOpenAI } from "../src/sdk/openai-agent.js";

const SESSION_BUDGET_USD = 0.10;
const LAB_TODAY = "Today is Monday, April 19, 2027.";
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => (flag(name) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const out = value("out");
if (!out) { console.error("stopped: name the run folder with --out"); process.exit(1); }

const openai = value("sdk") === "openai";
for (const f of [".secrets/anthropic.env", ".secrets/openai.env", ".secrets/connector.env"]) {
  try {
    for (const line of readFileSync(f, "utf8").split("\n")) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch { /* said below */ }
}
if (openai && !flag("no-judge")) { console.error("stopped: with --sdk openai, add --no-judge. Promptfoo runs the port's judge."); process.exit(1); }
if (!(openai ? process.env.OPENAI_API_KEY : process.env.ANTHROPIC_API_KEY)) { console.error(`stopped: no key. Paste your staging key into .secrets/${openai ? "openai" : "anthropic"}.env yourself, or finish on replay.`); process.exit(1); }

const sdk = JSON.parse(readFileSync("src/sdk/config.json", "utf8")) as { models: { claude: string; openai: string }; limits: { maxTurns: number; timeLimitSeconds: number } };
const prices = (JSON.parse(readFileSync("src/loop/config.json", "utf8")) as { prices: unknown }).prices;
const golden = loadGolden();
const only = value("cases")?.split(",");
const wanted = golden.cases.filter((c) => !only || only.includes(c.id));
const instructionsFile = value("instructions") ?? "agents/ap-worker.md";
const instructionsText = readFileSync(instructionsFile, "utf8").replace(/^---\n[\s\S]*?\n---\n?/, "").trim();
const system = `${instructionsText}\n\n${LAB_TODAY}`;
const save = (path: string, v: unknown) => { mkdirSync(`${out}/${path}`.replace(/\/[^/]*$/, ""), { recursive: true }); writeFileSync(`${out}/${path}`, JSON.stringify(v, null, 2) + "\n"); };
const client = openai ? undefined : new Anthropic();
const connectorUrl = process.env.CONNECTOR_URL ?? "http://127.0.0.1:8760/mcp", connectorToken = process.env.CONNECTOR_TOKEN ?? "";
const workerModel = openai ? sdk.models.openai : sdk.models.claude;

if (!flag("judge-only")) {
  const firstPrompt = value("first-prompt");
  const prompt = readFileSync(firstPrompt ?? EXTRACT_PROMPT_FILE, "utf8");
  const checks = loadExtractChecks();
  const extractor: MessagesClient = openai
    ? responsesAsMessages(new OpenAI() as unknown as ResponsesClient)
    : { messages: { create: (request) => client!.messages.create(request as never) as unknown as ReturnType<MessagesClient["messages"]["create"]> } };
  const extractions = wanted.filter((x): x is ExtractionCase => x.kind === "extraction");
  console.log(`extractions: ${extractions.length} invoices, ${firstPrompt ? 1 : 2} request(s) each${firstPrompt ? "" : ", and more only when a gate sends one"}`);
  for (const c of extractions) {
    const text = readFileSync(c.document, "utf8");
    if (firstPrompt) {
      // The step as Lab 24 left it: the invoice's text as the one user message, and the reply checked afterwards.
      if (openai) { console.error("stopped: --first-prompt runs on Claude only."); process.exit(1); }
      const request = firstExtractionRequest(text, prompt, workerModel);
      const response = await client!.messages.create(request as never) as unknown as { content: { type: string; text?: string }[]; stop_reason: string | null; usage?: unknown };
      const reply = response.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
      save(`extractions/${c.id}.json`, { case: c.id, invoice: c.invoice, request, reply, stop_reason: response.stop_reason, usage: response.usage });
      console.log(`${c.id} ${c.invoice}: ${checkReply(reply, response.stop_reason).status}`);
      continue;
    }
    const exchange = await extractInvoice(extractor, prompt, workerModel, { schema: checks.schema, tables: checks.tables, invoice: { ref: c.invoice, text } });
    save(`extractions/${c.id}.json`, { case: c.id, invoice: c.invoice, requests: exchange.requests, responses: exchange.responses });
    console.log(`${c.id} ${c.invoice}: ${exchange.result.status}${exchange.result.status === "needs_review" ? ` at the gate "${exchange.result.gate}"` : ""}, ${exchange.requests.length} requests`);
  }
  for (const c of wanted.filter((x): x is QuestionCase => x.kind === "question")) {
    if (openai) {
      // The worker's OpenAI version keeps its own instructions file (prompts/ap-worker-sdk.v1.md), as Lab 22 left it.
      const s = await askOpenAI(c.question, { connectorUrl, connectorToken, model: workerModel, maxTurns: sdk.limits.maxTurns, timeLimitSeconds: sdk.limits.timeLimitSeconds, tracing: false }, () => {});
      save(`answers/${c.id}.json`, { case: c.id, question: c.question, request: { prompt: c.question }, steps: s.history, answer: s.answer, stop: s.stop, turns: s.turns, tokens: s.tokens });
      console.log(`${c.id}: ${s.stop}, ${s.turns} model calls`);
      continue;
    }
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), sdk.limits.timeLimitSeconds * 1000);
    const options = { ...claudeOptions({
      connectorUrl, connectorToken,
      model: sdk.models.claude, maxTurns: sdk.limits.maxTurns, maxBudgetUsd: SESSION_BUDGET_USD,
      timeLimitSeconds: sdk.limits.timeLimitSeconds, persistSession: false,
    }, () => {}, abort), systemPrompt: system };
    const steps: unknown[] = [];
    let tools: string[] = [], answer = "", stop = "unknown", turns = 0, cost = 0;
    try {
      for await (const m of query({ prompt: c.question, options })) {
        if (m.type === "system" && m.subtype === "init") tools = m.tools;
        else if (m.type === "assistant") {
          for (const b of m.message.content) {
            if (b.type === "tool_use") steps.push({ type: "tool_call", id: b.id, name: b.name, input: b.input });
            else if (b.type === "text") steps.push({ type: "text", text: b.text });
          }
        } else if (m.type === "user" && Array.isArray(m.message.content)) {
          for (const b of m.message.content) if (b.type === "tool_result") steps.push({ type: "tool_result", tool_use_id: b.tool_use_id, is_error: b.is_error ?? false, content: b.content });
        } else if (m.type === "result") {
          stop = m.subtype; turns = m.num_turns; cost = m.total_cost_usd;
          if (m.subtype === "success") answer = m.result;
        }
      }
    } catch (error) {
      if (stop === "unknown") stop = abort.signal.aborted ? "time_limit" : `error: ${String(error)}`;
    } finally { clearTimeout(timer); }
    save(`answers/${c.id}.json`, { case: c.id, question: c.question, request: { system, prompt: c.question, tools }, steps, answer, stop, turns, cost_usd: cost });
    console.log(`${c.id}: ${stop}, ${turns} turns, $${cost.toFixed(4)}`);
  }
}

let judge: unknown = null;
if (!flag("no-judge")) {
  const config = JSON.parse(readFileSync(JUDGE_CONFIG_FILE, "utf8")) as { model?: string; max_tokens?: number };
  const model = judgeModel(config, sdk.models.claude); // fails here, at the start, when it is unset or the worker's
  const rubric = readFileSync(RUBRIC_FILE, "utf8");
  for (const c of wanted.filter((x): x is QuestionCase => x.kind === "question")) {
    const recorded = JSON.parse(readFileSync(`${out}/answers/${c.id}.json`, "utf8")) as { answer: string };
    const { verdict, reply } = await judgeAnswer(client!, { question: c.question, label: golden.labels.get(c.id) as QuestionLabel, answer: recorded.answer, rubric }, model, config.max_tokens);
    save(`verdicts/${c.id}.json`, { case: c.id, reply });
    console.log(`${c.id}: judge ${verdict.verdict}`);
  }
  judge = { model, rubric: RUBRIC_FILE };
}

save("manifest.json", {
  recorded: true, name: value("name") ?? "live", commit: value("commit") ?? null, recorded_on: new Date().toISOString().slice(0, 10),
  worker: { model: workerModel, prompt: openai ? "prompts/ap-worker-sdk.v1.md" : instructionsFile, runner: openai ? "Lab 22's worker on the OpenAI Agents SDK (src/sdk/openai-agent.ts)" : "Lab 22's SDK worker (src/sdk/claude-agent.ts), not the hosted worker" },
  extraction: { model: workerModel, prompt: value("first-prompt") ?? EXTRACT_PROMPT_FILE, api: openai ? "OpenAI Responses API" : "Claude Messages API" }, judge, prices,
});
console.log(`stored: ${out}`);
