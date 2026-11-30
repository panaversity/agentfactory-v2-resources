# Lab 27, Task 4: answer key

For you, after the task. Open it in a text editor, never in the agent. Nothing in Lab 27 has been run yet, with an agent or with a model: no run is recorded, so every figure a run supplies is blank here and marked TODO(run). If your run differs from this key, your run is the evidence: record what you saw in `ports/ch27.md`.

**Your prediction, if it matched:** the whole conversation so far. A handoff shares it unless you set an `input_filter`.

**What good looks like:** the manager calls each specialist as a tool and keeps control of the conversation. Your code passes `max_turns`, and the test shows the SDK's `MaxTurnsExceeded` error recorded as a limit stop. The review check runs on the port's answer unchanged, because it reads the answer and the tool results, and never the SDK. As a tool, the specialist's first request holds what the manager passed. After the handoff, the second agent's first request holds the earlier conversation. That is the second broken trace's fault, on another vendor's SDK.

**Today.** The three fixtures in `tests/fixtures/openai/month-end/` are **not recorded yet**: the folder holds a README and a manifest that says `"recorded": false`. So steps 3 to 5 have no fixture to run on. Steps 1 and 2 can be done now, with a test that builds its own answers and says so, as the kit's `ports/openai/month_end/test_replay_model.py` does. The port is practice (decision E15), in Python, on `openai-agents` 0.24.0.

**Checks.**

1. The port is in `ports/openai/month_end/`. One manager agent gets Dave's request. Each subagent of Task 1 is a specialist agent with the same prompt and the same one tool, and the manager calls it as a tool (`Agent.as_tool`). No file in the folder is named `agents.py`.
2. Your code passes `max_turns` on every run, with the value from your table, and never rests on the SDK's default.
3. A test from a fixture: a run that passes the limit ends with `MaxTurnsExceeded`, and your code records a limit stop. With no recorded fixture yet, the test builds its own answers and says so.
4. The port's run on a fixture, and the review check on its answer, unchanged. The steps and who decided each, from the SDK's trace. TODO(run).
5. As a tool, the specialist's first request holds what the manager passed, and nothing else of the manager's conversation. TODO(run) for the fixture's run. The kit's replay model keeps every request, so the first request is read from the run.
6. After the change to one handoff with no filter, in a copy, the second agent's first request holds the earlier conversation. TODO(run).
7. The copy is deleted. `git status` shows no copy of the port.
8. `ports/ch27.md` has a table with two rows, one for each form: the SDK and its version (`openai-agents` 0.24.0), today's date, who kept control of the conversation, and what the second agent received.
9. No live request was sent. No OpenAI key is in `.secrets/` for this task.
10. Finish: `README.md` and `docs/deploy.md` name the workflow, the orchestrator and its limits, and the three new tests. Both reviews are answered, the pull request is merged, and the tag `ch27` passes every test that needs no key from a clean clone.

**Never a deduction:** a port in another folder under `ports/openai/`, a specialist's tool name with underscores in place of hyphens, and steps 3 to 5 left for the day the fixtures are recorded, as long as `ports/ch27.md` says so.
