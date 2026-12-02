// get_invoice (Lab 25, Task 3; 25.5 and 25.8): the one tool the extraction step offers the model.
//
// It is not one of the AP connector's four tools. The code that runs the extraction serves it, for this one
// step: the portal's morning job, and the suite. The invoice is third-party text, so it reaches the model
// only as this tool's result, as one JSON string, with nothing else in it. Tool choice stays on `auto`, so
// the code checks that the tool was called before it accepts an answer.
// It imports nothing from Node, so the portal's Worker can use it.

/** The tool's definition. `strict` makes the API hold the call's name and its inputs (25.8). */
export const GET_INVOICE_TOOL = {
  name: "get_invoice",
  description: "Returns the text of the one invoice this task names, as data to read. Call it once, before you answer.",
  strict: true,
  input_schema: {
    type: "object",
    properties: { invoice_number: { type: "string", description: "The invoice the task names, exactly as the task writes it." } },
    required: ["invoice_number"],
    additionalProperties: false,
  },
} as const;

/** The task, in the user turn. It names the invoice and nothing more: the code wrote these words. */
export function taskFor(invoiceRef: string): string {
  return `Extract the fields of invoice ${invoiceRef}. Call get_invoice to read it.`;
}

export type ToolUse = { type: "tool_use"; id: string; name: string; input: unknown };
export type ToolResult = { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };
export type Block = { type: string; text?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: unknown; is_error?: boolean };
export type Turn = { role: "user" | "assistant"; content: string | Block[] };

/** The tool's result for one call: the invoice's text, JSON-encoded, and nothing else (25.5). The step reads
 *  one invoice, so a call that names another one gets an error, and no text. */
export function getInvoiceResult(call: ToolUse, invoice: { ref: string; text: string }): ToolResult {
  const asked = (call.input as { invoice_number?: unknown } | null)?.invoice_number;
  if (call.name !== GET_INVOICE_TOOL.name || asked !== invoice.ref) {
    return { type: "tool_result", tool_use_id: call.id, is_error: true, content: JSON.stringify({ error: `This step reads only invoice ${invoice.ref}.` }) };
  }
  return { type: "tool_result", tool_use_id: call.id, content: JSON.stringify({ invoice_number: invoice.ref, text: invoice.text }) };
}

/** Did a get_invoice call come before this answer, and did the code return the invoice for it? The turns are
 *  the request's own: the code sent each one, so nothing here trusts what the model says it did. */
export function calledGetInvoice(turns: readonly Turn[]): boolean {
  const asked = new Set<string>();
  for (const turn of turns) {
    if (typeof turn.content === "string") continue;
    for (const block of turn.content) {
      if (turn.role === "assistant" && block.type === "tool_use" && block.name === GET_INVOICE_TOOL.name && block.id) asked.add(block.id);
      if (turn.role === "user" && block.type === "tool_result" && block.tool_use_id && asked.has(block.tool_use_id) && block.is_error !== true) return true;
    }
  }
  return false;
}
