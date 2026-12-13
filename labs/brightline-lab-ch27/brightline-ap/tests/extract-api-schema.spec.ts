// What is sent to the API (Lab 25, Task 3, steps 2, 4 and 6). No model, no network, no key.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apiSchema, outputConfig, rangeRulesIn } from "../src/extract/api-schema.ts";
import { EXTRACT_PROMPT_FILE, EXTRACT_SCHEMA_FILE, extractionRequest } from "../src/extract/extract-invoice.ts";
import { lastJsonValue, schemaProblems, withListSpelling, type JsonSchema } from "../src/extract/json-schema.ts";
import { checks, GOOD } from "./extract-helpers.ts";

const full = checks.schema;
const properties = full.properties as Record<string, JsonSchema>;
const FORBIDDEN = ["minimum", "maximum", "multipleOf", "minLength", "maxLength"];

describe("the full schema (step 2)", () => {
  it("holds the eight fields 25.7 shows, all required, and refuses any other", () => {
    expect(full.required).toEqual(["number", "vendorId", "invoiceDate", "terms", "poNumber", "subtotalCents", "taxCents", "amountCents"]);
    expect(Object.keys(properties)).toEqual(full.required);
    expect(full.additionalProperties).toBe(false);
  });
  it("makes terms an enum of Brightline's five terms and other, and poNumber nullable", () => {
    expect(properties.terms.enum).toEqual(["Due on receipt", "Net 15", "Net 30", "Net 45", "Net 60", "other"]);
    expect(properties.poNumber.type).toEqual(["string", "null"]);
  });
  it("keeps 14.5's ranges: it is the schema the code checks against", () => {
    expect(rangeRulesIn(full).sort()).toEqual(["properties.amountCents.minimum", "properties.subtotalCents.minimum", "properties.taxCents.minimum"]);
  });
});

describe("what is sent (step 4)", () => {
  const sent = JSON.stringify(extractionRequest("INV-8340", "the rules", "a-model", full));
  it("holds no range and no length rule, anywhere in the request", () => {
    for (const key of FORBIDDEN) expect(sent).not.toContain(`"${key}"`);
    expect(rangeRulesIn(JSON.parse(sent))).toEqual([]);
    expect(rangeRulesIn(outputConfig(full))).toEqual([]);
  });
  it("fails this test for a schema that still holds any of the five", () => {
    for (const key of FORBIDDEN) {
      const withRule = { ...full, properties: { ...properties, taxCents: { type: "integer", [key]: 1 } } };
      expect(rangeRulesIn(withRule)).toContain(`properties.taxCents.${key}`);
      expect(rangeRulesIn(apiSchema(withRule))).toEqual([]);
    }
  });
  it("keeps everything else: the fields, the enum, the null and the closed object", () => {
    const stripped = apiSchema(full);
    expect(stripped.required).toEqual(full.required);
    expect(stripped.additionalProperties).toBe(false);
    expect((stripped.properties as Record<string, JsonSchema>).terms.enum).toEqual(properties.terms.enum);
    expect((stripped.properties as Record<string, JsonSchema>).amountCents).toEqual({ type: "integer", description: properties.amountCents.description });
  });
  it("leaves the full schema as it was", () => {
    apiSchema(full);
    expect(full).toEqual(JSON.parse(readFileSync(EXTRACT_SCHEMA_FILE, "utf8")));
  });
});

describe("the request, part by part (steps 5 and 6)", () => {
  const prompt = readFileSync(EXTRACT_PROMPT_FILE, "utf8");
  const request = extractionRequest("INV-8340", prompt, "a-model", full);
  it("puts the rules in the system prompt, and the task in the user turn", () => {
    expect(request.system).toBe(prompt.trim());
    expect(request.messages).toEqual([{ role: "user", content: "Extract the fields of invoice INV-8340. Call get_invoice to read it." }]);
  });
  it("sends no word of the invoice: its text arrives only as the tool's result", () => {
    expect(JSON.stringify(request)).not.toContain("Midwest");
  });
  it("offers the one strict tool, with tool choice on auto", () => {
    expect(request.tools).toMatchObject([{ name: "get_invoice", strict: true }]);
    expect(request.tool_choice).toEqual({ type: "auto" });
  });
  it("sends the stripped schema in output_config.format, with the type json_schema", () => {
    expect(request.output_config).toEqual({ format: { type: "json_schema", schema: apiSchema(full) } });
  });
  it("uses a prompt that no longer asks for JSON, and still says what null and other are for", () => {
    expect(EXTRACT_PROMPT_FILE).toBe("prompts/extract-invoice.v3.md");
    expect(prompt).not.toContain("JSON");
    expect(prompt).toContain("`null`");
    expect(prompt).toContain('choose "other"');
    expect(prompt).toContain("the total, including tax");
    for (const field of full.required as string[]) expect(prompt).toContain(`\`${field}\``);
  });
});

describe("the prompt's versions (Tasks 1 and 3)", () => {
  const v1 = readFileSync("prompts/extract-invoice.v1.md", "utf8").split("\n"), v2 = readFileSync("prompts/extract-invoice.v2.md", "utf8").split("\n");
  it("changes one sentence from version 1 to version 2, and leaves version 1 as it was", () => {
    expect(v2).toHaveLength(v1.length);
    const changed = v1.map((line, i) => [line, v2[i]]).filter(([a, b]) => a !== b);
    expect(changed).toEqual([["- `amountCents`: the invoice's total, in whole cents.", "- `amountCents`: the total, including tax, in whole cents."]]);
  });
});

describe("the code's own check against the full schema", () => {
  it("passes a good answer, and names each rule a bad one breaks", () => {
    expect(schemaProblems(full, GOOD)).toEqual([]);
    expect(schemaProblems(full, { ...GOOD, terms: "Net 30 days" }, "shape")[0]).toContain('terms must be one of "Due on receipt"');
    expect(schemaProblems(full, { ...GOOD, dueDate: "2027-03-03" }, "shape")).toEqual(["dueDate is a field the schema does not name"]);
    const { taxCents: _gone, ...missing } = GOOD;
    expect(schemaProblems(full, missing, "shape")).toEqual(["taxCents is missing"]);
    expect(schemaProblems(full, { ...GOOD, invoiceDate: "2027-02-30" }, "shape")[0]).toContain("must be a real date");
    expect(schemaProblems(full, { ...GOOD, amountCents: 4825.5 }, "shape")).toEqual(["amountCents must be integer, and it is number"]);
  });
  it("leaves the ranges to the value gate: shape passes a negative amount, and ranges refuses it", () => {
    expect(schemaProblems(full, { ...GOOD, taxCents: -1 }, "shape")).toEqual([]);
    expect(schemaProblems(full, { ...GOOD, taxCents: -1 }, "ranges")).toEqual(["taxCents must be 0 or more, and it is -1"]);
  });
  it("refuses a schema that holds a rule it does not know, and never skips one", () => {
    expect(() => schemaProblems({ type: "object", patternProperties: {} }, {})).toThrow("does not know: patternProperties");
  });
  it("matches an enum value ignoring case, and passes on the list's own spelling", () => {
    expect(withListSpelling(full, { ...GOOD, terms: "NET 30" })).toEqual(GOOD);
    expect(withListSpelling(full, { ...GOOD, terms: "Net 30 days" })).toEqual({ ...GOOD, terms: "Net 30 days" });
  });
  it("finds the last JSON value in free text, and never repairs one", () => {
    expect(lastJsonValue(`Here is a draft {"a": 1} and the answer:\n${JSON.stringify(GOOD)}\nThanks.`)).toEqual(GOOD);
    expect(lastJsonValue("I could not read this invoice.")).toBeUndefined();
    expect(lastJsonValue('{"number": "INV-8301", "vendorId": ')).toBeUndefined();
  });
});
