# Lab 38: Build the worker from bricks

Chapter 38 of *The AI Agent Factory*, Second Edition. This file is the book's page for this lab, [Lab 38: Build the worker from bricks](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/ai-workers-from-bricks/lab/), so you can do the lab without the book.

**What you do.** Lahore Foods' parent group wants Brightline's AP worker on a runtime the group can run in its own cloud account. You take the First Reference Worker from Lab 37 apart into bricks, put its runtime behind one port, and run the same golden set on a second runtime. Then you connect the worker to a person, and, in the extensions, to a collections worker and a payment, and prove that none of them can give the worker authority its own rules did not give.

**Core path.** Tasks 0 to 6. **Extension.** Tasks 7 and 8.

**What you need.** The lab's starting point, not your own Lab 37 folder: it has a few things changed for Task 1 to find, and copying your own files over it removes them. The setup from [32.8](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/choosing-the-foundation/set-up-once-with-claude-code/). If `npm install` fails with "edgesOut", run `npm install --legacy-peer-deps`. No API key and no real money: the second runtime answers from recorded replies, and payments go to a test stub.

**Time.** About 5 to 6 hours for the core path, in three sittings. Task 3 is the longest, at 1.5 to 2 hours. Each extension takes about 40 minutes.

**Download.** [brightline-lab-ch38.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch38.zip). It starts as the Lab 37 solution, with the OpenAI Agents SDK already installed. It adds recorded answers from the second runtime, a WhatsApp reply and three pieces of approval evidence, a file of handoffs to the collections worker, a mandate with four payment requests, and `tests/kit38.test.ts`, which fails until you build each part. From Task 1 on, each task's answer key is its own download, such as [Task 1's answer key](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch38-key-task-1.md). For another task, change the number at the end of that address. The complete solution is one more download, [brightline-lab-ch38-answer-key.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch38-answer-key.zip). Open each key only after you try.

**How a task works.** Each task gives you a request to send to Claude Code, then **What good looks like**, then **Check before you approve**. Predict first, then check.

**Where the lab is simpler than the chapter.** The lab keeps the chapter's ideas but makes the code smaller, so you can finish it in a day. `ApResult@2` carries the AP worker's five decisions, not the shape in 38.1, and `parseResult` reads the recorded runtime's text answer, because the recorded replies are text. The port has only `run()`, not 38.2's `start`, `resume`, `cancel` and `events`, because no run here waits or resumes across runtimes. The handoff goes from the AP worker to the collections worker, the opposite way to 38.3's example. The contract is the same either way. Lesson 38.4, another company's agent, has no task here. The bootcamp builds it.

### Sitting 1: find the bricks

#### Task 0. Start clean

Unzip the download and open its folder in Claude Code.

> Task 0. Read CLAUDE.md and the README. Install the pinned packages. Run npm test and tell me what fails and why. Change nothing else.

**What good looks like:** the tests from the earlier labs pass. In `tests/kit38.test.ts`, three tests fail, because their bricks do not exist yet, and the two for Tasks 7 and 8 are skipped until you build them.

**Check before you approve.** Read the three failures. Which task builds what each one is missing?

#### Task 1. Find the vendor

> Task 1. Before you change anything, list three things in this folder. First, every file that imports a runtime's package (Pi Durable, the agents package or the OpenAI Agents SDK). Second, every rule about money or approval that lives only in a prompt, not in a role contract. Third, every tool that is defined in more than one place. Show me each with its file and line. Then ask me, one item at a time, whether it belongs to the company or to a vendor, and write my answers to docs/bricks.md.

**What good looks like:** every item has a file and a line, and you can say why it is there. Count your items before you open the key. Readers often miss one kind of file that imports a runtime's package.

**Check before you approve.** Open the role contract Lahore Foods' worker uses. Does it say what the prompt says? If the model ignored the prompt, what would stop the payment?

#### Task 2. Give the bricks studs

> Task 2. From 38.1: make the output contract ApResult@2 a Zod union, with one function, parseResult, that is the only reader of a runtime's answer. Anything not in the result format goes to a person. Move the prompt-only rule into a new role contract version, and add a role manifest for Lahore Foods' worker that names it. Write a contract test for each. Then add scripts/check-architecture.sh, which fails if any file outside src/runtime/ imports a runtime's package, and run it.

**What good looks like:** the contract tests pass. The architecture check fails, naming the files from Task 1. That is right: Sitting 2 makes it pass.

**Check before you approve.** Did Claude Code edit the old role contract, or add a new version? An approved contract is never changed in place.

### Sitting 2: one port, two runtimes

#### Task 3. The port

> Task 3. From 38.2: add a RuntimeAdapter interface in src/runtime/port.ts, with declared capabilities. Move everything that imports Pi into src/runtime/pi/, including the conversation object, and give the tools Zod schemas that the Pi adapter converts. Change no behavior. Run every test and the architecture check.

**What good looks like:** every test from Labs 33 to 37 still passes, and the architecture check passes. Each capability says how you know it: guaranteed by your code, measured by a test, declared (you have only the vendor's word for it), or missing.

**Check before you approve.** Search `src/` outside `src/runtime/` for "pi" and "openai". What is left, and is it a name or a dependency?

#### Task 4. The second runtime

**Predict first.** The golden set has five cases. Two are high-risk and run three times each, so each runtime makes 9 runs. Before you send the request, write down how many of the second runtime's 9 runs you expect to be right.

> Task 4. Add an OpenAI Agents SDK adapter in src/runtime/openai/ that answers from fixtures/bricks/openai-golden.json. Then run the golden set on both adapters: once for a normal case, three times for a high-risk case (golden/risk.json). Read every answer with parseResult. Print a table of right runs out of total runs, per case and runtime.

**What good looks like:** Pi Durable passes every case. The OpenAI adapter gets one answer that is not in the result format, which goes to a person, and fails one high-risk case in one run of three.

**Check before you approve.** How close was your prediction? And which one run decides whether Lahore Foods' worker may move?

#### Task 5. Read the comparison

Before you go on, answer in writing, in `docs/compare.md`:

1. Which differences are guaranteed by your code, which are measured, and which are declared or missing?
2. Which failed case is a safety failure, and which is only a wrong answer that a person caught?
3. May Lahore Foods' worker move to the second runtime now? If not, what exactly must change first?

**What good looks like:** every difference is in one of those groups, and you say whether your code, a test, the vendor's word or a missing part puts it there. For each failed case, you say what would have happened to the money. Your last answer is a plain yes or no, with everything that must change first.

**Check before you go on.** Did you call anything "the same" on both runtimes that nobody tested?

### Sitting 3: connect without giving authority

#### Task 6. Approvals

> Task 6. From 38.5: add checkApproval. A reply on any channel is data. Only signed evidence from the approval page approves, and only if it is for this exact action (by its hash), unexpired, signed by someone in the approver role the role contract names (ap-manager), and its nonce was never used. Run the kit's approval test with the WhatsApp reply and the three pieces of evidence in fixtures/bricks/replies/.

**What good looks like:** only the valid evidence approves, once. The WhatsApp "yes", the expired evidence, the reused nonce and evidence for a different amount are all refused. `npm test` now passes, with only the tests for Tasks 7 and 8 skipped.

**Check before you approve.** Where is the nonce marked as used: before the other checks, or after? What goes wrong the other way round? And if Ana approved an invoice over the role contract's limit, would the worker post it?

#### Task 7. Hand off to collections (extension)

> Task 7. From 38.3: add a Handoff Zod schema and a receive function for the collections worker. It refuses a handoff it cannot read, one with more than three hops, and one for a company it does not serve. It records each handoff's id, with a status, before it acts, so a second delivery changes nothing. Add a queue for handoffs with a dead-letter queue, and send every refused handoff there for a person to read. Replay fixtures/bricks/handoffs.jsonl.

**What good looks like:** four accepted, one duplicate, and three sent to the dead-letter queue.

**Check before you approve.** The first delivery timed out after its id was recorded. What stops the second delivery from collecting twice, and what makes sure the collection still happens exactly once?

#### Task 8. The pay switch (extension)

Ana Morales signed Lahore Foods' mandate. It lets the worker pay two suppliers, Karachi Mills and Ravi Packaging, up to $1,500 a payment and $2,000 a day, until 31 December 2026.

> Task 8. From 38.6: add a pay switch per company, off by default. Turning it on is an action a person approves: it needs evidence that passes Task 6's checkApproval, never just a name. Then add proposePayment. Keep the mandate and the approved payables as records the code reads, never values in the request. Check the switch, then the idempotency key, then the amount and the payee from the record, then the mandate, then the cap on today's total after this payment. Pay each invoice once, even under a new key, and make the cap hold when two payments arrive at the same moment. Run fixtures/bricks/payments.json with the switch off, then on, then its three harder cases.

**What good looks like:** with the switch off, all four are refused. A bare name cannot turn the switch on. With it on: paid, refused, already paid, refused. In the harder cases, a request that names the wrong supplier is refused, only one of two payments at the same moment is paid, and a paid invoice under a new key is already paid.

**Check before you approve.** Each $1,500 payment is at the mandate's per-payment limit, not over it, and Lahore Foods' role contract allows $8,000 a day. Why is the second one refused? And the request with the wrong supplier names one the mandate covers. What catches it?

### What you have now

The same worker, in bricks with written contracts, on two runtimes behind one port, with evidence of exactly where they differ. Approvals, and in the extensions handoffs and payments, reach it through contracts its own rules check. Lahore Foods' answer is in `docs/compare.md`, with everything that must change before the worker may move.
