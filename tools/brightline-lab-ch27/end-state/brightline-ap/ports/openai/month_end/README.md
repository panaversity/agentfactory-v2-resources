# The month-end orchestrator on the OpenAI Agents SDK (Lab 27, Task 4)

Task 4's code goes in this folder. It is Python, on the `openai-agents` package that `py/pyproject.toml`
pins, and it is practice: the lab's required tasks are on Claude.

| File | What |
| --- | --- |
| `replay_model.py` | The kit's. A model for the Agents SDK that answers from a fixture and keeps every request each agent was sent. With it the port runs with no key |
| `test_replay_model.py` | The kit's two tests of it. `npm run test:port:py` |

You add the port here in Task 4, with its turn-limit test in a file named `test_*.py`, so the same command
runs it.

**No fixture is recorded yet.** `tests/fixtures/openai/month-end/` holds a README and a manifest that says
`"recorded": false`. Until the three runs are recorded, a test builds its own answers, as the kit's two
tests do, and says so.

The folder is `month_end`, with an underscore, because Python imports it. Never name a file here
`agents.py`: the SDK itself is imported as `agents`.
