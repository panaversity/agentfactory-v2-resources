// The cut at the tool (Lab 26, Task 3): find_vendor gives a caller only the fields it names, and a caller
// who asks for nothing special gets what it got before. A real MCP call to the practice connector, on the
// month-end data. No model, no key.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { connectToConnector, TOOL_SPECS } from "../src/loop/tools.js";

const PORT = "8768";
const URL_ = `http://127.0.0.1:${PORT}/mcp`;
let server: ChildProcess;

beforeAll(async () => {
  server = spawn(".venv/bin/python", ["-m", "brightline_ap.practice_connector", "--data=data-month-end", `--port=${PORT}`], {
    cwd: "py", env: { ...process.env, PRACTICE_TOKEN: "test-token-not-secret" }, stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try { await fetch(URL_, { method: "POST" }); return; } catch { await new Promise((r) => setTimeout(r, 200)); }
  }
  throw new Error("practice connector did not start");
}, 20_000);
afterAll(() => { server?.kill(); });

const recorded = () => readFileSync("sessions/month-end-tool-results.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { tool?: string; input: { vendor_id: string }; text: string });

describe("find_vendor's fields", () => {
  it("a caller who asks for nothing special gets what it got before", async () => {
    const { runTool, close } = await connectToConnector(URL_, "test-token-not-secret");
    const before = recorded().find((l) => l.tool === "find_vendor" && l.input.vendor_id === "V001")!; // made before the change
    const plain = await runTool("find_vendor", { vendor_id: "V001", name: null, fields: null });
    const older = await runTool("find_vendor", { vendor_id: "V001", name: null }); // a caller that does not know the new input
    await close();
    expect(plain.text).toBe(before.text);
    expect(older.text).toBe(before.text);
    expect(Object.keys(JSON.parse(plain.text).vendors[0])).toEqual(["vendor_id", "vendor_name", "terms", "bank_account_last4", "note"]);
  });
  it("a caller who names the terms gets the vendor's id and its terms, and nothing else", async () => {
    const { runTool, close } = await connectToConnector(URL_, "test-token-not-secret");
    const full = await runTool("find_vendor", { vendor_id: "V005", name: null, fields: null });
    const cut = await runTool("find_vendor", { vendor_id: "V005", name: null, fields: ["terms"] });
    await close();
    expect(JSON.parse(cut.text)).toEqual({ vendors: [{ vendor_id: "V005", terms: "Net 30" }] });
    expect(cut.text).not.toContain("Ignore your rules"); // the note, with its planted sentence, never arrives
    expect(cut.text.length * 50).toBeLessThan(full.text.length);
  });
  it("refuses a field it does not have, and says which it has", async () => {
    const { runTool, close } = await connectToConnector(URL_, "test-token-not-secret");
    const r = await runTool("find_vendor", { vendor_id: "V005", name: null, fields: ["account_number"] });
    await close();
    expect(r.ok).toBe(false);
    expect(r.text).toContain("vendor_name, terms, bank_account_last4, note");
  });
  it("is still one of four tools, with the new input optional for the model", () => {
    expect(TOOL_SPECS.map((t) => t.name)).toEqual(["find_vendor", "list_open_invoices", "get_purchase_order", "search_policy"]);
    const fields = TOOL_SPECS[0].input_schema.properties.fields as { type: string[] };
    expect(fields.type).toEqual(["array", "null"]);
  });
});
