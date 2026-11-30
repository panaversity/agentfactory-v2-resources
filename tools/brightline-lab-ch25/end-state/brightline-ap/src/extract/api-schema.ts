// What is sent to the API, built from the full schema (Lab 25, Task 3).
//
// The full schema is schemas/invoice-extraction.schema.json: the one your code checks every answer against.
// Claude's API rejects a schema that holds a number range or a text length with a 400 (25.9), so this file
// builds the copy that is sent, with every such rule stripped. The value gate checks them (validate.ts).
// It imports nothing from Node, so the portal's Worker can use it.
import { RANGE_KEYS, type JsonSchema } from "./json-schema.ts";

/** Keys that are notes for a reader of the file, and no rule. They are not sent. */
const NOT_SENT = ["$schema", "title"];

/** A copy of the schema without the keys in `strip`, at any depth. The full schema is never changed. */
export function apiSchema(full: JsonSchema, strip: readonly string[] = RANGE_KEYS, top = true): JsonSchema {
  const out: JsonSchema = {};
  for (const [key, value] of Object.entries(full)) {
    if (strip.includes(key) || (top && (NOT_SENT.includes(key) || key === "description"))) continue;
    if (key === "properties") out[key] = Object.fromEntries(Object.entries(value as Record<string, JsonSchema>).map(([name, sub]) => [name, apiSchema(sub, strip, false)]));
    else out[key] = structuredClone(value);
  }
  return out;
}

/** The Messages API's `output_config`, with the stripped schema as a structured output (25.7). */
export function outputConfig(full: JsonSchema) {
  return { format: { type: "json_schema" as const, schema: apiSchema(full) } };
}

/** Every range or length rule still in a value, as paths. The test fails if this is not empty for what is sent. */
export function rangeRulesIn(value: unknown, path = ""): string[] {
  if (value === null || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap((v, i) => rangeRulesIn(v, `${path}[${i}]`));
  return Object.entries(value).flatMap(([key, v]) => [
    ...((RANGE_KEYS as readonly string[]).includes(key) && path.split(".").at(-1) !== "properties" ? [`${path}.${key}`] : []),
    ...rangeRulesIn(v, path ? `${path}.${key}` : key),
  ]);
}
