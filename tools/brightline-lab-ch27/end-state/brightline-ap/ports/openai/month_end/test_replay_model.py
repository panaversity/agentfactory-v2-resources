"""The kit's replay model (Lab 27, Task 4). No model, no network, no key.

These two tests show that a fixture can show what an agent's model was sent, on the pinned OpenAI Agents
SDK. The answers in them are built by the test, and none is a recording.
"""

from __future__ import annotations

import asyncio
import json

import pytest
from agents import Agent, Runner, function_tool, set_tracing_disabled

from replay_model import NotRecorded, ReplayModel, RequestLog, load_fixture

set_tracing_disabled(True)


@function_tool
def echo(text: str) -> str:
    """Returns the text."""
    return text


def test_the_log_keeps_every_request_an_agent_was_sent():
    log = RequestLog()
    agent = Agent(name="a", instructions="Rules.", tools=[echo],
                  model=ReplayModel("a", [[{"type": "function_call", "name": "echo", "arguments": {"text": "hello"}}], [{"type": "message", "text": "done"}]], log))
    result = asyncio.run(Runner.run(agent, "the first message", max_turns=4))
    assert result.final_output == "done"
    assert len(log.of("a")) == 2
    assert log.first("a").instructions == "Rules." and log.first("a").tools == ["echo"]
    assert log.first("a").input == [{"content": "the first message", "role": "user"}]
    assert any(item.get("type") == "function_call_output" and item.get("output") == "hello" for item in log.of("a")[1].input)


def test_a_placeholder_fixture_is_not_a_recorded_run(tmp_path):
    with pytest.raises(NotRecorded):
        load_fixture(tmp_path / "missing.json")
    p = tmp_path / "manifest.json"
    p.write_text(json.dumps({"recorded": False, "note": "TODO(run): not recorded yet."}))
    with pytest.raises(NotRecorded):
        load_fixture(p)
