
## The review's two builds (Chapter 27)

Neither build is deployed. Both run on the builder's own computer, against the practice connector, with a turn limit and a $1.00 budget.

- **Before either runs for Dave.** Decide with whose access the workflow's own code calls the connector. Today it uses the builder's test token for the practice connector, as `npm run month-end` does. That question is open in the lab's page.
- **The budget.** The workflow's is `sessions/month-end.config.json`, held by `RunMeter` in your own loop's code. The orchestrator's is `maxBudgetUsd`, held by the SDK. A subagent spends from the same budget.
- **`needs_review`.** The workflow marks an invoice no branch covers, and it waits for Ana Morales. Nothing sends it to her yet: the review is a file, and the portal does not show it.
- **A new subagent.** Add its prompt as a file in `prompts/`, with the one tool its step needs and a turn limit of its own. The port reads the same file.
- **Checks with no key.** `npm run test:architecture`, `npm run test:port:py`, `npm run typecheck`, `npm run typecheck:sdk`.
