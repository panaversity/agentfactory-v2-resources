// The extraction on OpenAI's Responses API (Lab 25, Task 5; 25.11).
//
// The port is one mapping, in two directions. `responsesRequest` writes the request the Responses API takes,
// from the request the gates already build. `asGateResponse` reads what comes back into the three things the
// gates read: the stop reason, the tool calls and the text. Everything after that is unchanged: the same
// gates.ts, the same validate.ts, the same full schema, the same golden set and labels.
//
// What differs from Claude's Messages API, and where it is handled:
//   - A decline is a `refusal` item in the content, not a stop reason. It maps to the stop reason `refusal`,
//     and its content is dropped unread, so the first gate stops it and nothing parses it.
//   - A cut answer is a status of `incomplete` with the reason `max_output_tokens`. It maps to `max_tokens`,
//     so the gate asks once more with a higher limit.
//   - The schema goes in `text.format`, with the type `json_schema` and `strict` on. In strict mode every field
//     is required, and a field that may be empty is a union with `null`: the full schema already says both.
//   - A strict schema here accepts `minimum` and `maximum`, so the ranges stay in what is sent. The value gate
//     checks them all the same.
//   - The rules go in `instructions`, which the Responses API reads as a developer message.
//   - get_invoice is a strict function tool. Its result goes back as a `function_call_output` item.
//     TODO(editor): the lab's page does not say how the invoice's text reaches the model on OpenAI, and OpenAI
//     advises untrusted input in user messages. This port keeps the tool, so the same first gate applies.
// It imports nothing from Node and no SDK: the caller passes the client in.
import { apiSchema } from "../../../src/extract/api-schema.ts";
import { runGates, type ApiResponse, type Exchange, type ExtractionRequest, type GateDeps, type MessagesClient } from "../../../src/extract/gates.ts";
import { extractionRequest } from "../../../src/extract/extract-invoice.ts";
import type { Block } from "../../../src/extract/get-invoice.ts";
import type { JsonSchema } from "../../../src/extract/json-schema.ts";

/** Rules OpenAI's strict mode does not take. The number ranges stay. */
export const STRIPPED_FOR_OPENAI = ["minLength", "maxLength", "multipleOf", "exclusiveMinimum", "exclusiveMaximum"] as const;

export type ResponsesItem = { type?: string; role?: string; status?: string; content?: unknown; call_id?: string; name?: string; arguments?: string; output?: string };
export type ResponsesRequest = {
  model: string; instructions: string; input: ResponsesItem[]; max_output_tokens: number; store: false;
  tools: { type: "function"; name: string; description: string; strict: true; parameters: unknown }[]; tool_choice: "auto";
  text: { format: { type: "json_schema"; name: string; strict: true; schema: JsonSchema } };
};
export type ResponsesResponse = { status?: string | null; model?: string; incomplete_details?: { reason?: string } | null; output: ResponsesItem[]; usage?: unknown };
/** The part of OpenAI's client this port uses. The pinned SDK's client fits it, and so does a fake. */
export type ResponsesClient = { responses: { create(request: ResponsesRequest): PromiseLike<ResponsesResponse> } };

/** The Responses API's request, from the request the gates build. `fullSchema` is the same file Claude's is built from. */
export function responsesRequest(request: ExtractionRequest, fullSchema: JsonSchema): ResponsesRequest {
  const input: ResponsesItem[] = [];
  for (const turn of request.messages) {
    if (typeof turn.content === "string") { input.push({ role: turn.role, content: turn.content }); continue; }
    for (const block of turn.content) {
      if (block.type === "tool_use") input.push({ type: "function_call", call_id: block.id, name: block.name, arguments: JSON.stringify(block.input) });
      else if (block.type === "tool_result") input.push({ type: "function_call_output", call_id: block.tool_use_id, output: String(block.content) });
      else if (block.type === "text") input.push({ role: turn.role, content: block.text ?? "" });
    }
  }
  const tools = (request.tools as { name: string; description: string; input_schema: unknown }[])
    .map((t) => ({ type: "function" as const, name: t.name, description: t.description, strict: true as const, parameters: t.input_schema }));
  return {
    model: request.model, instructions: request.system, input, max_output_tokens: request.max_tokens, store: false, tools, tool_choice: "auto",
    text: { format: { type: "json_schema", name: "invoice_extraction", strict: true, schema: apiSchema(fullSchema, STRIPPED_FOR_OPENAI) } },
  };
}

/** One response, as the gates read it. The order matters: a decline first, then a cut answer, and only then
 *  anything the model wrote. */
export function asGateResponse(response: ResponsesResponse): ApiResponse {
  const messages = response.output.filter((item) => item.type === "message");
  const parts = messages.flatMap((m) => (Array.isArray(m.content) ? (m.content as { type?: string; text?: string }[]) : []));
  if (parts.some((p) => p.type === "refusal")) return { stop_reason: "refusal", content: [], model: response.model, usage: response.usage };
  const text: Block[] = parts.filter((p) => p.type === "output_text").map((p) => ({ type: "text", text: p.text ?? "" }));
  if (response.status === "incomplete") {
    const reason = response.incomplete_details?.reason;
    return { stop_reason: reason === "max_output_tokens" ? "max_tokens" : `incomplete: ${reason ?? "no reason given"}`, content: text, model: response.model, usage: response.usage };
  }
  const calls: Block[] = response.output.filter((item) => item.type === "function_call")
    .map((item) => ({ type: "tool_use", id: item.call_id, name: item.name, input: parseArguments(item.arguments) }));
  if (calls.length) return { stop_reason: "tool_use", content: calls, model: response.model, usage: response.usage };
  return { stop_reason: response.status === "completed" ? "end_turn" : `status: ${String(response.status)}`, content: text, model: response.model, usage: response.usage };
}

function parseArguments(text: string | undefined): unknown {
  try { return JSON.parse(text ?? ""); } catch { return null; }
}

/** OpenAI's client, behind the one method the gates call. */
export function responsesAsMessages(openai: ResponsesClient, fullSchema?: JsonSchema): MessagesClient {
  return { messages: { create: async (request) => asGateResponse(await openai.responses.create(responsesRequest(request, fullSchema ?? schemaOf(request)))) } };
}

/** The schema a request already carries, for a caller that does not pass the full one: ranges stripped. */
function schemaOf(request: ExtractionRequest): JsonSchema {
  return (request.output_config as { format: { schema: JsonSchema } }).format.schema;
}

/** One invoice on OpenAI, through the same gates. */
export function extractInvoiceOnOpenAI(openai: ResponsesClient, prompt: string, model: string, deps: GateDeps): Promise<Exchange> {
  return runGates(responsesAsMessages(openai, deps.schema), extractionRequest(deps.invoice.ref, prompt, model, deps.schema), deps);
}
