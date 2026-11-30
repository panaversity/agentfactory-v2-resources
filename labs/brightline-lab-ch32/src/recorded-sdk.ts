// Recorded answers for a worker on the OpenAI Agents SDK. The lab ships this file.
// Like src/recorded.ts, it reads the transcript, never a counter, so it keeps working after a crash.
// Use it as the Agent's model: new Agent({ ..., model: new RecordedSdkModel() }).
import { Usage, type Model, type ModelRequest, type ModelResponse } from "@openai/agents";

/** Recorded answers for the SDK worker, read from the transcript like the Pi fixture. */
export class RecordedSdkModel implements Model {
  async getResponse(req: ModelRequest): Promise<ModelResponse> {
    const items = Array.isArray(req.input) ? (req.input as any[]) : [];
    const results = items.filter((i) => i.type === "function_call_result");
    const last = results[results.length - 1];
    const call = (name: string, args: object) => ({
      usage: new Usage(),
      output: [{ type: "function_call", callId: `call-${name}`, name, arguments: JSON.stringify(args), status: "completed" } as any],
    });
    const say = (text: string) => ({ usage: new Usage(), output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text }] } as any] });
    if (!last) return call("lookup_invoice", { invoice: "INV-1001" });
    if (last.name === "lookup_invoice") return call("post_invoice", { invoice: "INV-1001" });
    const out = typeof last.output === "string" ? last.output : (last.output?.text ?? JSON.stringify(last.output));
    if (/not approved|rejected/i.test(out)) return say("Not posted. Ana Morales rejected INV-1001.");
    return say(`INV-1001 from Acme Supplies, $1,250.00: ${out}.`);
  }
  async *getStreamedResponse(): AsyncIterable<any> { throw new Error("not used"); }
}

