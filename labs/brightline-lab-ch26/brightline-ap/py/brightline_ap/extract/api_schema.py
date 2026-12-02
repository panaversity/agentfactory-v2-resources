"""What is sent to the API, built from the full schema (Lab 25, Task 3). The twin of src/extract/api-schema.ts.

Claude's API rejects a schema that holds a number range or a text length with a 400 (25.9), so this file
builds the copy that is sent, with every such rule stripped. The value gate checks them (validate.py).
"""
from __future__ import annotations

import copy
from typing import Any

from .json_schema import RANGE_KEYS

_NOT_SENT = ("$schema", "title", "description")


def api_schema(full: dict[str, Any], strip: tuple[str, ...] = RANGE_KEYS, top: bool = True) -> dict[str, Any]:
    """A copy of the schema without the keys in `strip`, at any depth. The full schema is never changed."""
    out: dict[str, Any] = {}
    for key, value in full.items():
        if key in strip or (top and key in _NOT_SENT):
            continue
        out[key] = {name: api_schema(sub, strip, False) for name, sub in value.items()} if key == "properties" else copy.deepcopy(value)
    return out


def output_config(full: dict[str, Any]) -> dict[str, Any]:
    """The Messages API's `output_config`, with the stripped schema as a structured output (25.7)."""
    return {"format": {"type": "json_schema", "schema": api_schema(full)}}


def range_rules_in(value: Any, path: str = "") -> list[str]:
    """Every range or length rule still in a value, as paths. The test fails if this is not empty for what is sent."""
    if isinstance(value, list):
        return [p for i, v in enumerate(value) for p in range_rules_in(v, f"{path}[{i}]")]
    if not isinstance(value, dict):
        return []
    found: list[str] = []
    for key, v in value.items():
        if key in RANGE_KEYS and path.split(".")[-1] != "properties":
            found.append(f"{path}.{key}")
        found += range_rules_in(v, f"{path}.{key}" if path else key)
    return found
