# Prompting guide test: the evidence

*The AI Agent Factory* reports a small test on its [ChatGPT page](https://agentfactory.panaversity.org/claude-and-chatgpt-2/tour/chatgpt/): the same three jobs, given once with a weak prompt and once with a clear brief. This folder holds the evidence behind that test, so you can check it or run it yourself. The jobs, the companies and the people in them are invented.

| Folder | What it holds |
| --- | --- |
| `job-1-payment-run`, `job-2-email`, `job-3-wrong-total` | The source files for each job |
| `runs/prompts` | The exact text each model received, weak and clear |
| `runs/claude-opus-5-6`, `runs/gpt-6-3-astra`, `runs/gemini-auto` | The 18 answers |
| `scoring-keys` | How the answers were scored |
| `runs/results.md` | The scores, item by item, and how the test was run |

## What this test can and cannot show

It is a first sign, not proof.

- Each prompt ran only once. Another run could give a different score.
- Claude wrote the jobs, the prompts and the keys before the runs, and scored every answer, its own included. No person has checked the scores.
- The same author wrote the prompts and the keys, so the clear briefs name some of the things that the keys reward. The plainest case is job 3: its clear brief says to test another explanation, which points the model away from the trap.
- It does not compare the models. They ran in different apps, and the Gemini app chose its own model.
- Six of the 40 points are for things that only the clear brief spelled out, such as a word limit. `runs/results.md` shows them apart from the points for doing the job right.

## What is missing

- The spreadsheets that ChatGPT made in its chats were not saved.
- The ChatGPT answers were copied from the page, so their headings and tables are rebuilt.
- Gemini's repeated file listings in job 3 are shortened, and a note about the tester's app settings is left out of one answer. Each cut is marked.

## Try it yourself

1. Choose a job, and paste its weak prompt from `runs/prompts` into a new chat.
2. Paste the clear brief for the same job into another new chat.
3. Score both answers with the key in `scoring-keys`, before you open `runs/results.md`. Never show the key to the model.

Then write a clear brief for a job of your own, and compare it with the prompt you would normally write.
