// A small checker for the part of JSON Schema that schemas/invoice-extraction.schema.json uses (Lab 25).
// It is plain code with no model call and no package. It imports nothing from Node, so the portal's Worker
// can use it.
//
// It checks: type, enum, pattern, format "date", required, properties, additionalProperties: false, and the
// range and length rules (minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf, minLength,
// maxLength). It refuses a schema that holds any other rule: a checker that skips a rule it does not know
// would pass answers the schema's author meant to stop.
export type JsonSchema = { [key: string]: unknown };

/** The rules the API will not carry (25.9). api-schema.ts strips them, and the value gate checks them. */
export const RANGE_KEYS = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength"] as const;
const SHAPE_KEYS = ["type", "enum", "pattern", "format", "required", "properties", "additionalProperties"];
const NOTES = ["$schema", "title", "description"];

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}
const isRealDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) && new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text;

/** Which rules to check: the shape (the schema gate), the ranges (the value gate's first check), or both. */
export type Part = "shape" | "ranges" | "all";

/** The value's problems against the schema, as plain sentences. An empty list means it passed. */
export function schemaProblems(schema: JsonSchema, value: unknown, part: Part = "all", path = ""): string[] {
  const at = path || "the answer";
  for (const key of Object.keys(schema)) {
    if (!SHAPE_KEYS.includes(key) && !(RANGE_KEYS as readonly string[]).includes(key) && !NOTES.includes(key)) throw new Error(`The schema holds a rule this checker does not know: ${key}${path ? ` at ${path}` : ""}`);
  }
  const shape = part !== "ranges", ranges = part !== "shape";
  const problems: string[] = [];
  const actual = typeOf(value);
  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? (schema.type as string[]) : [schema.type as string];
    const fits = allowed.includes(actual) || (actual === "integer" && allowed.includes("number"));
    if (!fits) return shape ? [`${at} must be ${allowed.join(" or ")}, and it is ${actual}`] : [];
  }
  if (shape && Array.isArray(schema.enum) && !schema.enum.includes(value)) problems.push(`${at} must be one of ${schema.enum.map((v) => JSON.stringify(v)).join(", ")}, and it is ${JSON.stringify(value)}`);
  if (typeof value === "string") {
    if (shape && typeof schema.pattern === "string" && !new RegExp(schema.pattern).test(value)) problems.push(`${at} must match ${schema.pattern}, and it is ${JSON.stringify(value)}`);
    if (shape && schema.format !== undefined) {
      if (schema.format !== "date") throw new Error(`The schema holds a format this checker does not know: ${String(schema.format)}`);
      if (!isRealDate(value)) problems.push(`${at} must be a real date, YYYY-MM-DD, and it is ${JSON.stringify(value)}`);
    }
    if (ranges && typeof schema.minLength === "number" && value.length < schema.minLength) problems.push(`${at} must have at least ${schema.minLength} characters`);
    if (ranges && typeof schema.maxLength === "number" && value.length > schema.maxLength) problems.push(`${at} must have at most ${schema.maxLength} characters`);
  }
  if (typeof value === "number" && ranges) {
    if (typeof schema.minimum === "number" && value < schema.minimum) problems.push(`${at} must be ${schema.minimum} or more, and it is ${value}`);
    if (typeof schema.maximum === "number" && value > schema.maximum) problems.push(`${at} must be ${schema.maximum} or less, and it is ${value}`);
    if (typeof schema.exclusiveMinimum === "number" && value <= schema.exclusiveMinimum) problems.push(`${at} must be more than ${schema.exclusiveMinimum}, and it is ${value}`);
    if (typeof schema.exclusiveMaximum === "number" && value >= schema.exclusiveMaximum) problems.push(`${at} must be less than ${schema.exclusiveMaximum}, and it is ${value}`);
    if (typeof schema.multipleOf === "number" && value % schema.multipleOf !== 0) problems.push(`${at} must be a multiple of ${schema.multipleOf}, and it is ${value}`);
  }
  if (actual === "object") {
    const object = value as Record<string, unknown>, properties = (schema.properties ?? {}) as Record<string, JsonSchema>;
    if (shape) {
      for (const name of (schema.required ?? []) as string[]) if (!Object.hasOwn(object, name)) problems.push(`${path ? `${path}.` : ""}${name} is missing`);
      if (schema.additionalProperties === false) for (const name of Object.keys(object)) if (!Object.hasOwn(properties, name)) problems.push(`${path ? `${path}.` : ""}${name} is a field the schema does not name`);
    }
    for (const [name, sub] of Object.entries(properties)) if (Object.hasOwn(object, name)) problems.push(...schemaProblems(sub, object[name], part, path ? `${path}.${name}` : name));
  }
  return problems;
}

/** Matches each enum value to the schema's list ignoring upper and lower case, and passes on the list's own
 *  spelling (25.9). Anything that matches no entry is left as it is, for the schema check to refuse. */
export function withListSpelling(schema: JsonSchema, value: unknown): unknown {
  if (typeof value === "string" && Array.isArray(schema.enum)) {
    const match = schema.enum.find((entry) => typeof entry === "string" && entry.toLowerCase() === value.toLowerCase());
    return match ?? value;
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value) && schema.properties) {
    const properties = schema.properties as Record<string, JsonSchema>;
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([name, v]) => [name, Object.hasOwn(properties, name) ? withListSpelling(properties[name], v) : v]));
  }
  return value;
}

/** The last JSON object or array in a text (25.10): try to parse a value starting at each `{` or `[`, and keep
 *  the last one that parses. Returns undefined when there is none. It never repairs, and never guesses. */
export function lastJsonValue(text: string): unknown {
  const whole = text.trim();
  try { const v: unknown = JSON.parse(whole); if (v !== null && typeof v === "object") return v; } catch { /* look inside */ }
  let found: unknown, end = 0;
  for (let start = 0; start < text.length; start += 1) {
    if (text[start] !== "{" && text[start] !== "[") continue;
    if (start < end) continue; // inside a value that already parsed
    const close = text[start] === "{" ? "}" : "]";
    for (let stop = text.indexOf(close, start); stop !== -1; stop = text.indexOf(close, stop + 1)) {
      try { found = JSON.parse(text.slice(start, stop + 1)); end = stop + 1; break; } catch { /* try a longer piece */ }
    }
  }
  return found;
}
