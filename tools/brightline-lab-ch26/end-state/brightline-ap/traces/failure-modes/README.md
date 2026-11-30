# Six traces to name: not recorded yet

TODO(run): not recorded yet. When they are, this folder holds six files, `trace-1.json` to `trace-6.json`.
The file names say nothing about the failure, because naming it is your task. Each is a real run of the
lab's model under a condition set up on purpose, recorded with its request:

| Field | Holds |
| --- | --- |
| `question` | What was asked |
| `request` | What the code sent: the instructions, the prompt, the tool names, and every value handed over from an earlier step |
| `steps` | Each tool call and its result, in order |
| `answer` | The worker's answer |
| `stop` | Why the run stopped |
| `runs` | Only in the trace that needs more than one run: the same request's other answers |

TODO(editor): which condition gives which of the six names is not decided (the facts file, O24.5). The
authors' proposal is in the labs repository, in `tools/brightline-lab-ch24/record/traces.yaml`.
