"""A model for the OpenAI Agents SDK that answers from saved responses, and keeps every request (Lab 27, Task 4).

The port runs with no key: each agent gets a ReplayModel in place of a model name. The SDK's own runner
still runs the loop, calls the tools, counts the turns and raises its own errors. Only the model's answers
come from a file.

    log = RequestLog()
    manager = Agent(name="manager", model=ReplayModel("manager", fixture["agents"]["manager"], log), ...)

Every request an agent's model was sent goes into the log, in order: the agent's name, its instructions,
the input items, and the names of its tools and handoffs. So `log.first("policy-search")` is the first
request that agent received, which Task 4 reads part by part.

A fixture's `agents` maps each agent's name to its responses, in order. One response is a list of output
items in two short forms:
    {"type": "function_call", "name": "search_policy", "arguments": {"query": "..."}, "call_id": "call_1"}
    {"type": "message", "text": "..."}
When an agent has no response left, the last one is given again. That is how a fixture holds a model that
never stops asking for a tool.
"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from agents import Model, ModelResponse, Usage
from openai.types.responses import ResponseFunctionToolCall, ResponseOutputMessage, ResponseOutputText


class NotRecorded(Exception):
    """The fixture is a placeholder: no run is recorded yet."""


@dataclass
class Request:
    agent: str
    instructions: str | None
    input: list[Any]
    tools: list[str]
    handoffs: list[str]


@dataclass
class RequestLog:
    requests: list[Request] = field(default_factory=list)

    def of(self, agent: str) -> list[Request]:
        return [r for r in self.requests if r.agent == agent]

    def first(self, agent: str) -> Request:
        return self.of(agent)[0]


def input_text(items: list[Any]) -> str:
    """Every word of a request's input items, as one text, for a test that asks what a request held."""
    return json.dumps(items, default=str)


def load_fixture(path: str | Path) -> dict[str, Any]:
    """A fixture file. Raises NotRecorded for a placeholder, so no test passes on an empty file."""
    p = Path(path)
    if not p.exists():
        raise NotRecorded(f"No recorded run at {p}.")
    fixture = json.loads(p.read_text(encoding="utf-8"))
    if not fixture.get("recorded") and not fixture.get("scripted"):
        raise NotRecorded(f"{p} is not recorded yet: {fixture.get('note', '')}")
    return fixture


class ReplayModel(Model):
    def __init__(self, agent: str, responses: list[list[dict[str, Any]]], log: RequestLog) -> None:
        if not responses:
            raise ValueError(f"The fixture has no response for the agent {agent!r}.")
        self.agent, self.responses, self.log, self.sent = agent, responses, log, 0

    async def get_response(self, system_instructions, input, model_settings, tools, output_schema, handoffs, tracing,
                           *, previous_response_id=None, conversation_id=None, prompt=None) -> ModelResponse:
        items = [{"role": "user", "content": input}] if isinstance(input, str) else list(input)
        self.log.requests.append(Request(self.agent, system_instructions, json.loads(json.dumps(items, default=str)),
                                         [t.name for t in tools], [h.tool_name for h in handoffs]))
        answer = self.responses[min(self.sent, len(self.responses) - 1)]
        self.sent += 1
        return ModelResponse(output=[self._item(o, i) for i, o in enumerate(answer)], usage=Usage(requests=1), response_id=None)

    def _item(self, o: dict[str, Any], i: int) -> Any:
        if o["type"] == "function_call":
            args = o.get("arguments", {})
            return ResponseFunctionToolCall(type="function_call", name=o["name"], call_id=o.get("call_id") or f"call_{self.agent}_{self.sent}_{i}",
                                            arguments=args if isinstance(args, str) else json.dumps(args))
        if o["type"] == "message":
            return ResponseOutputMessage(id=f"msg_{self.agent}_{self.sent}_{i}", type="message", role="assistant", status="completed",
                                         content=[ResponseOutputText(type="output_text", text=o["text"], annotations=[])])
        raise ValueError(f"A fixture's output item must be a function_call or a message, not {o['type']!r}.")

    def stream_response(self, *args: Any, **kwargs: Any) -> AsyncIterator[Any]:
        raise NotImplementedError("The port's fixtures are not streamed.")
