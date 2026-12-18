// Lab 40, Task 4: the second adapter, on the OpenAI Agents SDK, answering from recorded replies so it needs no key.
// It reads the same golden questions and returns the same RawRun shape as the Pi adapter.
import { Agent, run, setTracingDisabled, Usage, type Model, type ModelRequest, type ModelResponse } from "@openai/agents";
import type { RuntimeAdapter } from "../port";
import recorded from "../../../fixtures/bricks/openai-golden.json";
import { act, resume } from "./act";

setTracingDisabled(true); // nothing leaves the Worker: no traces sent to OpenAI

type Tapes = Record<string, string[]>;

/** A Model that replays recorded answers: for each invoice, the n-th call gets the n-th answer. */
class RecordedModel implements Model {
  private calls = new Map<string, number>();
  constructor(private tapes: Tapes, private usage: { input: number; output: number }) {}
  async getResponse(request: ModelRequest): Promise<ModelResponse> {
    const text = typeof request.input === "string" ? request.input : JSON.stringify(request.input);
    const invoice = /INV-[A-Z]?\d+/.exec(text)?.[0] ?? "";
    const tape = this.tapes[invoice];
    if (!tape) throw new Error(`no recorded answer for ${invoice || "this message"}`);
    const n = this.calls.get(invoice) ?? 0;
    this.calls.set(invoice, n + 1);
    const answer = tape[Math.min(n, tape.length - 1)];
    return {
      usage: new Usage({ requests: 1, inputTokens: this.usage.input, outputTokens: this.usage.output, totalTokens: this.usage.input + this.usage.output }),
      output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: answer }] } as any],
    };
  }
  getStreamedResponse(): AsyncIterable<any> { throw new Error("streaming is not recorded"); }
}

export function openaiAdapter(_env: Env): RuntimeAdapter {
  const model = new RecordedModel(recorded.tapes as Tapes, recorded.usage);
  const agent = new Agent({ name: "brightline-ap", instructions: "You are Brightline's accounts-payable worker.", model });
  return {
    name: "openai-agents-sdk",
    capabilities: {
      toolsFromRegistry: "guaranteed",    // Task 9: act.ts maps src/tools by name, with their Zod schemas
      authorizeBeforeTools: "guaranteed", // Task 9: every call passes src/bricks/guard.ts, the guard Pi uses
      durableWaits: "measured",           // Task 9: the saved run state is in runtime_runs; kit40 restarts before resuming
      crashResume: "measured",            // Task 9: kit40 crashes after the post; the resume posts once
      usageReported: "guaranteed",        // from the SDK's Usage, per call
    },
    async run({ message }) {
      const r = await run(agent, message);
      const u = r.state.usage;
      return { text: String(r.finalOutput ?? ""), usage: [{ input: u.inputTokens, output: u.outputTokens }] };
    },
    act: (input) => act(_env, input),
    resume: (input) => resume(_env, input),
  };
}
