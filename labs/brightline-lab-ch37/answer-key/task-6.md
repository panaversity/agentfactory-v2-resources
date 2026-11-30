# Task 6. Port (optional)

`answer-key/task6/model-openai.ts` adds dated OpenAI prices beside `model.ts`. `answer-key/task6/port.test.ts` reprices Lahore Foods' 57 judge rows from their recorded tokens and runs the same statement. To run it: copy `model-openai.ts` to `src/` and `port.test.ts` to `tests/`, then `npx vitest run tests/port.test.ts --disableConsoleIntercept`.

With Lab 35's placeholder price for `openai-small` ($0.05 input, $0.40 output per million tokens), the model line falls from $1.89 to $1.85, and Contribution II rises by $0.04. Replace the placeholder with the price on OpenAI's pricing page on the day you do the task, and date it.

**What to notice.** Moving one activity to a cheaper model saves cents. Review is dollars. The port is worth doing for the data rule or for quality, rarely for the money alone. And the judge must still clear its 0.85 minimum on the golden set (Lab 35 recorded 0.875 for this model).

The `answer-key/` files named here are in `brightline-lab-ch37-answer-key.zip`. Unzip it inside your lab folder.
