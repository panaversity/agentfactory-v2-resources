"""Run the practice connector's own tool code, call by call, on one data folder, and print each answer.

    <a venv's python> connector_calls.py <a brightline-ap> <data folder>  < calls.json  > answers.json

build_lab26.py starts this with the Python of an installed brightline-ap (py/.venv), because the practice
connector imports the MCP package. It reads a JSON list of {"tool", "input"} and prints a JSON list of
{"ok", "text"}: the text is what the connector sends over MCP for that call (its value as JSON with an
indent of 2, or "Error executing tool <name>: <message>"), and ok is false when the tool raised its error. No model is called, and no network is used.
"""
import json
import pathlib
import sys

root, folder = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2]
sys.argv = [sys.argv[0], f"--data={folder}"]
sys.path.insert(0, str(root / "py"))
import brightline_ap.practice_connector as pc  # noqa: E402

assert pc.ROOT == root, (pc.ROOT, root)
out = []
for call in json.load(sys.stdin):
    args = {k: v for k, v in call["input"].items() if v is not None}   # the loop drops a strict tool's nulls
    try:
        out.append({"ok": True, "text": json.dumps(getattr(pc, call["tool"])(**args), indent=2)})
    except pc.ToolError as e:
        out.append({"ok": False, "text": f"Error executing tool {call['tool']}: {e}"})
json.dump(out, sys.stdout)
