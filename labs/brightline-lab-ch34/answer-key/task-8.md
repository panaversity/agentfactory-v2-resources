# Task 8. A timer, and a port

The reminder arrives in the second conversation after `npm run advance -- 3d`: "Reminder: INV-2118 is still not paid. Ana has not answered." Ana's approval still waits in the first conversation.

The reminder is pushed with `this.lifecycle.jobs.push({ id, fn: "remind", time })` and handled in `onJob`. Search the code for `setAlarm`: there should be no match outside Lifecycle.

**The port.** A Claude Managed Agents session can start the same Workflow through a tool that calls your Worker, for example `POST /c/<conversation>/submit` or a small `/start` route, with the same stable process ID. The handoff needs no change: the process ID, `startOnce`, the outbox and the consumer are all on your side. What changes is who holds the conversation, and so where the result of step 10 must go.
