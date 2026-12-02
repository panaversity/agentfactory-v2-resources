"""The month-end orchestrator on the OpenAI Agents SDK (Lab 27, Task 4; 27.7). Practice, on fixtures only.

The same column of docs/architecture.md, "the orchestrator", built with another vendor's parts:

    the orchestrator        one manager agent. It gets Dave's request and keeps control of the conversation
    each subagent           a specialist agent, with the same prompt file and the same one tool, which the
                            manager calls as a tool (Agent.as_tool). Only its answer comes back
    the turn limit          max_turns, passed by this code on every run. The SDK's own default is never used
    a limit stop            the SDK raises MaxTurnsExceeded, and this code records the stop as "max_turns"
    the review check        unchanged: it reads the answer and the tool results from the trace, never the SDK

This file sends no request by itself. Each agent's model is whatever the caller passes: a ReplayModel in a
test or a fixture run. No handoff is defined here. Task 4 tried one in a copy, and the copy is deleted.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

from agents import Agent, MaxTurnsExceeded, Model, Runner, function_tool, set_tracing_disabled

ROOT = Path(__file__).resolve().parents[3]
# The turn limit from docs/architecture.md, the row "when the run stops". The same value as
# ORCHESTRATOR_LIMITS.maxTurns in src/agents/month-end-orchestrator.ts.
MAX_TURNS = 60
SPECIALIST_MAX_TURNS = 6
FORMAT = "run-trace/1"

# One specialist for each of Task 1's subagents: its name, its prompt file and its only tool.
SPECIALISTS = {
    "vendor-lookup": ("prompts/subagent-vendor-lookup.v1.md", "find_vendor",
                      "Looks up a vendor's payment terms by vendor id. Give it one or more vendor ids. It answers one line for each: the id and the terms."),
    "po-lookup": ("prompts/subagent-po-lookup.v1.md", "get_purchase_order",
                  "Looks up the purchase order of an invoice by invoice number. Give it one or more invoice numbers. It answers one line for each: the purchase order, both amounts and whether they match."),
    "policy-search": ("prompts/subagent-policy-search.v1.md", "search_policy",
                      "Finds the policy line for a question about accounts payable policy. Give it one or more questions. It answers one line for each: the rule's words, then its file and line."),
}

# A connector call: the tool's name and its input in, and (ok, text) out. A fixture run answers from the
# kit's own tool results. A live run would call the connector over MCP.
CallTool = Callable[[str, dict[str, Any]], tuple[bool, str]]


@dataclass
class RunRecord:
    """One run as spans, in the format src/trace/run-trace.ts reads, so npm run check:review reads the port's run."""
    head: dict[str, Any]
    spans: list[dict[str, Any]] = field(default_factory=list)
    end: dict[str, Any] | None = None

    def tool(self, agent: str | None, name: str, given: dict[str, Any], ok: bool, text: str) -> None:
        n = len(self.spans) + 1
        self.spans.append({"type": "span", "n": n, "kind": "tool", "name": name, "id": f"call_{n}", "started_by": "model", "parent": agent,
                           "invoice": given.get("invoice_number"), "input": given, "output": text, "ok": ok})

    def finish(self, stop: str, turns: int, answer: str) -> None:
        self.end = {"type": "end", "stop": stop, "limit_stop": stop == "max_turns", "turns": turns, "cost_usd": None, "answer": answer}

    def text(self) -> str:
        return "\n".join(json.dumps(line) for line in [self.head, *self.spans, *([self.end] if self.end else [])]) + "\n"


def connector_tools(call: CallTool, record: RunRecord, agent: str | None) -> dict[str, Any]:
    """The connector's four read tools as function tools. Each call is written to the record as one span."""
    def run(name: str, given: dict[str, Any]) -> str:
        given = {k: v for k, v in given.items() if v is not None}
        ok, text = call(name, given)
        record.tool(agent, name, given, ok, text)
        return text

    @function_tool
    def find_vendor(vendor_id: str) -> str:
        """Find one vendor by its id. Returns the vendor's terms."""
        return run("find_vendor", {"vendor_id": vendor_id})

    @function_tool
    def list_open_invoices(page_size: int | None = None, page: str | None = None) -> str:
        """List the open invoices, a page at a time. Pass next_page back as page until it is empty."""
        return run("list_open_invoices", {"page_size": page_size, "page": page})

    @function_tool
    def get_purchase_order(invoice_number: str) -> str:
        """The purchase order of one invoice, by the invoice's number."""
        return run("get_purchase_order", {"invoice_number": invoice_number})

    @function_tool
    def search_policy(query: str) -> str:
        """Search Brightline's AP policies. Returns passages, each with its file and line."""
        return run("search_policy", {"query": query})

    return {"find_vendor": find_vendor, "list_open_invoices": list_open_invoices, "get_purchase_order": get_purchase_order, "search_policy": search_policy}


def manager_instructions(root: Path = ROOT) -> str:
    """The orchestrator's instructions, from the same two files the Claude build reads."""
    import re
    newest = max(root.glob("prompts/ap-worker.v*.md"), key=lambda p: int(re.search(r"v(\d+)", p.name).group(1)))  # type: ignore[union-attr]
    rules = re.sub(r' ?Today is [^.\n]*\.(?: "This week" means [^.\n]*\.)?', "", newest.read_text(encoding="utf-8")).rstrip() + "\n"
    return rules + (root / "prompts/month-end-orchestrator.v1.md").read_text(encoding="utf-8").strip() + "\n"


def build_manager(models: dict[str, Model | str], call: CallTool, record: RunRecord, root: Path = ROOT) -> Agent:
    """One manager, and each specialist as a tool. `models` gives each agent's model by the agent's name."""
    set_tracing_disabled(True)  # traces leave your process by default, so the lab turns them off (22.8)
    tools: list[Any] = list(connector_tools(call, record, None).values())  # the manager keeps the four read tools
    for name, (prompt_file, tool, description) in SPECIALISTS.items():
        specialist = Agent(name=name, instructions=(root / prompt_file).read_text(encoding="utf-8").rstrip(), model=models[name],
                           tools=[connector_tools(call, record, name)[tool]])
        # As a tool, the specialist receives only what the manager passes, and the manager keeps the conversation.
        # Its own turn limit is passed here too.
        tools.append(specialist.as_tool(tool_name=name.replace("-", "_"), tool_description=description, max_turns=SPECIALIST_MAX_TURNS))
    return Agent(name="manager", instructions=manager_instructions(root), model=models["manager"], tools=tools)


async def run_review(manager: Agent, first_message: str, record: RunRecord, max_turns: int = MAX_TURNS) -> RunRecord:
    """One run. max_turns is always passed: this code never rests on the SDK's default."""
    try:
        result = await Runner.run(manager, first_message, max_turns=max_turns)
        record.finish("done", result.context_wrapper.usage.requests, str(result.final_output or ""))
    except MaxTurnsExceeded:
        # The SDK's own error for a run that passes the limit. Recorded as a limit stop, with no answer.
        record.finish("max_turns", max_turns, "")
    return record


def run_head(request: str, model: str, max_turns: int, note: str, scripted: bool, recorded: bool) -> dict[str, Any]:
    return {"type": "run", "format": FORMAT, "build": "port", "session": "sessions/month-end.md", "recorded": recorded, "scripted": scripted, "note": note,
            "date": "2027-04-30", "company": "org_brightline", "request": request, "model": model,
            "prices": {"checked_on": "", "input": 0, "output": 0, "cacheWrite": 0, "cacheRead": 0},
            "limits": {"maxTurns": max_turns, "maxCostUsd": None, "maxSeconds": None}, "settings": {"sdk": "openai-agents", "specialists": list(SPECIALISTS)}}
