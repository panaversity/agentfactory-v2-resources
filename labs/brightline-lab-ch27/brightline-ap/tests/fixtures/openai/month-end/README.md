# Task 4's fixtures, for the OpenAI Agents SDK: not recorded yet

Lab 27's files are in this folder, `tests/fixtures/openai/month-end/`. The folder above it is Lab 24's, and
`extract/` beside it is Lab 25's.

TODO(run): not recorded yet. When they are, this folder holds three fixtures, each the answers of one run of
the month-end orchestrator on the OpenAI Agents SDK, in the shape `ports/openai/month_end/replay_model.py`
reads:

| File | The run |
| --- | --- |
| `manager-as-tools.json` | One manager, with each specialist called as a tool |
| `one-handoff.json` | The same run, with one specialist changed into a handoff with no filter |
| `past-the-limit.json` | A run that passes the turn limit |

`manifest.json` says `"recorded": false` until then, and `npm run port:month-end` stops with exit 2.

**What a fixture holds.** The model's answers only, agent by agent, in order. It does not hold a request.
When the port runs on a fixture, the SDK's own runner builds every request again, and the replay model keeps
each one. So the first request a specialist received is read from that run, not from the file. The kit's
test `ports/openai/month_end/test_replay_model.py` shows this works on the pinned SDK, with answers the test
builds itself.

```json
{
  "recorded": true, "scripted": false, "note": "", "sdk": "openai-agents 0.24.0", "model": "", "recorded_on": "",
  "request": "Tell me which open invoices are a problem, and why, with the policy line for each.",
  "first_message": "Today is Friday, April 30, 2027. ...",
  "max_turns": 60,
  "agents": {
    "manager": [[{"type": "function_call", "name": "list_open_invoices", "arguments": {"page_size": 10}}], [{"type": "message", "text": "..."}]],
    "policy-search": [[{"type": "function_call", "name": "search_policy", "arguments": {"query": "..."}}], [{"type": "message", "text": "..."}]]
  }
}
```

The tool results are not in a fixture either. The port answers each connector call from
`sessions/month-end-tool-results.jsonl`, which the practice connector's own code made.
