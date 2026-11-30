"""A small checker for the part of JSON Schema that schemas/invoice-extraction.schema.json uses (Lab 25).

The twin of src/extract/json-schema.ts: plain code, no model call and no package. It refuses a schema that
holds a rule it does not know, because a checker that skips a rule would pass answers the schema's author
meant to stop.
"""
from __future__ import annotations

import json
import re
from datetime import date
from typing import Any

RANGE_KEYS = ("minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength")
_SHAPE_KEYS = ("type", "enum", "pattern", "format", "required", "properties", "additionalProperties")
_NOTES = ("$schema", "title", "description")


def _type_of(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "integer" if value.is_integer() else "number"
    if isinstance(value, str):
        return "string"
    return "array" if isinstance(value, list) else "object"


def _is_real_date(text: str) -> bool:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        return False
    try:
        date.fromisoformat(text)
    except ValueError:
        return False
    return True


def schema_problems(schema: dict[str, Any], value: Any, part: str = "all", path: str = "") -> list[str]:
    """The value's problems against the schema, as plain sentences. `part` is "shape" (the schema gate),
    "ranges" (the value gate's first check) or "all". An empty list means the value passed."""
    at = path or "the answer"
    for key in schema:
        if key not in _SHAPE_KEYS and key not in RANGE_KEYS and key not in _NOTES:
            raise ValueError(f"The schema holds a rule this checker does not know: {key}{f' at {path}' if path else ''}")
    shape, ranges = part != "ranges", part != "shape"
    problems: list[str] = []
    actual = _type_of(value)
    if "type" in schema:
        allowed = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
        if not (actual in allowed or (actual == "integer" and "number" in allowed)):
            return [f"{at} must be {' or '.join(allowed)}, and it is {actual}"] if shape else []
    if shape and isinstance(schema.get("enum"), list) and value not in schema["enum"]:
        problems.append(f"{at} must be one of {', '.join(json.dumps(v) for v in schema['enum'])}, and it is {json.dumps(value)}")
    if isinstance(value, str):
        if shape and isinstance(schema.get("pattern"), str) and not re.search(schema["pattern"], value):
            problems.append(f"{at} must match {schema['pattern']}, and it is {json.dumps(value)}")
        if shape and "format" in schema:
            if schema["format"] != "date":
                raise ValueError(f"The schema holds a format this checker does not know: {schema['format']}")
            if not _is_real_date(value):
                problems.append(f"{at} must be a real date, YYYY-MM-DD, and it is {json.dumps(value)}")
        if ranges and "minLength" in schema and len(value) < schema["minLength"]:
            problems.append(f"{at} must have at least {schema['minLength']} characters")
        if ranges and "maxLength" in schema and len(value) > schema["maxLength"]:
            problems.append(f"{at} must have at most {schema['maxLength']} characters")
    if actual in ("integer", "number") and ranges:
        if "minimum" in schema and value < schema["minimum"]:
            problems.append(f"{at} must be {schema['minimum']} or more, and it is {value}")
        if "maximum" in schema and value > schema["maximum"]:
            problems.append(f"{at} must be {schema['maximum']} or less, and it is {value}")
        if "exclusiveMinimum" in schema and value <= schema["exclusiveMinimum"]:
            problems.append(f"{at} must be more than {schema['exclusiveMinimum']}, and it is {value}")
        if "exclusiveMaximum" in schema and value >= schema["exclusiveMaximum"]:
            problems.append(f"{at} must be less than {schema['exclusiveMaximum']}, and it is {value}")
        if "multipleOf" in schema and value % schema["multipleOf"] != 0:
            problems.append(f"{at} must be a multiple of {schema['multipleOf']}, and it is {value}")
    if isinstance(value, dict):
        properties: dict[str, Any] = schema.get("properties", {})
        prefix = f"{path}." if path else ""
        if shape:
            problems += [f"{prefix}{name} is missing" for name in schema.get("required", []) if name not in value]
            if schema.get("additionalProperties") is False:
                problems += [f"{prefix}{name} is a field the schema does not name" for name in value if name not in properties]
        for name, sub in properties.items():
            if name in value:
                problems += schema_problems(sub, value[name], part, f"{prefix}{name}")
    return problems


def with_list_spelling(schema: dict[str, Any], value: Any) -> Any:
    """Matches each enum value to the schema's list ignoring upper and lower case, and passes on the list's
    own spelling (25.9). Anything that matches no entry is left as it is, for the schema check to refuse."""
    if isinstance(value, str) and isinstance(schema.get("enum"), list):
        return next((e for e in schema["enum"] if isinstance(e, str) and e.lower() == value.lower()), value)
    if isinstance(value, dict) and "properties" in schema:
        return {k: with_list_spelling(schema["properties"][k], v) if k in schema["properties"] else v for k, v in value.items()}
    return value


_MISSING = object()


def last_json_value(text: str) -> Any:
    """The last JSON object or array in a text (25.10): try to parse a value starting at each `{` or `[`, and
    keep the last one that parses. Returns MISSING when there is none. It never repairs, and never guesses."""
    try:
        whole = json.loads(text.strip())
        if isinstance(whole, (dict, list)):
            return whole
    except ValueError:
        pass
    decoder = json.JSONDecoder()
    found: Any = _MISSING
    end = 0
    for start, ch in enumerate(text):
        if ch not in "{[" or start < end:
            continue
        try:
            found, end = decoder.raw_decode(text, start)
        except ValueError:
            continue
    return found


MISSING = _MISSING
