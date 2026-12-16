# Lab 39: Switch the provider, then choose one

Chapter 39 of *The AI Agent Factory*, Second Edition. This file is the book's page for this lab, [Lab 39: Switch the provider, then choose one](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/keep-the-worker-change-the-model/lab/), so you can do the lab without the book.

**What you do.** Lahore Foods wants a second model provider for its supplier-payment duty. You put every model call behind one port and qualify a second provider. Then you prove that the worker can switch providers in the middle of the reference day without changing a rule. Then Farah Malik forbids one provider, and you prove it receives nothing. Last, you write down what you measured, and what you only read.

**What you need.** The lab's starting point: the Lab 38 solution with a few things planted for you to find. Start from it even if you finished Lab 38, because the kit reads its tables. The setup from [32.8](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/choosing-the-foundation/set-up-once-with-claude-code/). No API key, no card and no Cloudflare account.

**Download.** [brightline-lab-ch39.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch39.zip). It starts as the Lab 38 solution, with four changes for you to find. It adds three stand-in providers and their recorded replies, and the duty's cases with graded runs. It also adds Lahore Foods' provider policy, lab prices, an empty `docs/benchmarks.md`, and the kit test. Each task's answer key is its own download, such as [Task 1's answer key](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch39-key-task-1.md). For another task, change the number at the end of that address. The complete solution is one more download, [brightline-lab-ch39-answer-key.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch39-answer-key.zip). Unzip it outside your lab folder, so Claude Code cannot read it while you work, and open it only after you try.

**Where the lab is simpler than the chapter.** The providers are stand-ins in the folder that answer from recorded replies. They are not Anthropic, DeepSeek and Alibaba Cloud through AI Gateway, so the lab costs nothing. They behave like the real ones where it matters. Everything you send them is counted in bytes. And a provider that keeps a conversation on its side will not read another provider's. The cases come with graded runs, so you score models without running them. The prices are invented for the lab, dated 13 December 2026, so check each provider's price page for real ones. The graded runs are invented too. They say nothing about how these real models perform. Which provider Lahore Foods forbids is its choice in this story, not a judgment of that provider. The held-out cases in the folder are **practice** cases. You and your coding agent can see them, so they teach the scoring but cannot be the final check. Your instructor keeps four unseen cases and swaps them in to check your league. In real work, keep held-out cases outside the working copy the same way.

**How a task works.** Each task gives you a request to send to Claude Code, then **What good looks like**, then **Check before you approve**. Make a prediction, then check it.

**Core path.** Tasks 0 to 6, in two sittings. The model league (Task 5) is part of the core: choosing models on evidence is what this chapter is for.

### The providers

| Name in this lab | Provider | Model | Lab price per million tokens (in, out) |
| --- | --- | --- | --- |
| A | Anthropic | `claude-haiku-5-5` | $0.10, $0.50 |
| B | DeepSeek | `deepseek-flash` | $0.30, $1.20 |
| C | Alibaba Cloud | `qwen3.7-flash` | $0.03, $0.13 |

Today the worker always calls A. B is the second provider you qualify and switch to. C is the cheap challenger in Task 5. The model names are the lab's names for one model of each provider, and the prices are the lab's registry prices, read on 13 December 2026: they are not today's list prices. Check both before you rely on them.

### Sitting 1: the port and the switch

#### Task 0. Start clean

Run `npm install`, then `npm test`. The earlier labs' tests pass. `tests/kit39.test.ts`, `kit39-switch.test.ts` and `kit39-prohibit.test.ts` fail: six tests in all, one for each of Tasks 1 to 6. Read the failures.

#### Task 1. The model port

> Task 1. Read 39.2. Build src/models/: the only code that talks to a provider. It holds the catalog: each model, its provider, its price with the date it was read, and what it can do. It holds a route per company and duty. And it holds an outbound request log, written before each request leaves, with no key and no prompt text in it. Today's route for both companies is A. Move every call to src/standins/providers.ts into the port, and add a check that fails if any other file calls a provider.

**What good looks like:** the kit's architecture check names the files that call a provider directly. There are three, not one. They are the old `src/ambient/model.ts`, a warm-up in `src/health.ts`, and a "polish" step in `src/ambient/revision.ts` that rewrites the reply after Farah approved it. The polish step goes, not into the port: Farah approved the draft she saw, so the worker sends exactly that. The reference day still passes, and every request the day sends has a log row.

**Check before you approve.** Read one log row. Could you tell from it which company, task and provider it was, and how big the request was, without seeing what it said?

#### Task 2. Qualify two providers

> Task 2. Read 39.2 and 39.5. Write qualify: score a model on the duty's cases in fixtures/models/cases.json and fixtures/models/held-out/cases.json from its graded runs. A model qualifies only if every high-risk case passes all three of its runs. Its pass rate must be at least 0.90, and nothing may be invented. Refuse incomplete evidence, and name each gap. A gap is a case with no runs, a high-risk case with fewer than three, a run nobody graded, a run with no token count, or runs for a case not in the set. Qualify A and B for Lahore Foods, and only those two. C is Task 5's challenger. setRoute refuses a model that is not in the catalog or not qualified for that company and duty.

**What good looks like:** A and B both qualify, with pass^3 of 1 on the high-risk cases. B's pass rate is 0.976: one normal case failed once. A route to a made-up model is refused. A route to B for Acme is refused, because B was qualified for Lahore Foods, not Acme. Evidence with a case missing, or a high-risk case run only twice, is refused, and the reason names the case.

**Check before you approve.** Why is "pass rate 0.976" not enough on its own to qualify a model?

#### Task 3. The switch at a checkpoint

> Task 3. Read 39.3. Run the reference day on A until the 08:15 restart. At the restart, route the duty to B, with no fallback. Continue the day on B. Check the four pass conditions. B withdraws both of the first options and prepares the new one. The owner's restrictions hold. There is no second alert. And no duty, permission or approval rule is edited.

**Predict first.** Will the switch pass on the first try? If not, where will it break?

**What good looks like:** if the first run fails, read the error before changing anything. It names the defect a switch exists to find, and the fix belongs in the worker, not in the route. After the fix, the re-plan request is rebuilt from the task record alone, both 08:00 options are withdrawn, and B's new option is prepared. B also proposes something the record does not support. Code withdraws it.

**Check before you approve.** Open the 08:30 request in the log and in the code. Could a third provider continue from it?

### Sitting 2: the policy and the records

#### Task 4. Zero bytes to a prohibited provider

The day after the reference day, Farah writes the policy in `fixtures/models/policy-lahore-foods.json`: Lahore Foods' data must never go to DeepSeek, "including tests and health checks".

> Task 4. Read 39.4. Add setPolicy. Apply it in a fixed order: policy first, capability second, cost last. A prohibited provider is removed before anything else, even when it is the routed primary, and cannot be routed. Set Lahore Foods' policy, run the reference day, and show from the log and the wire that DeepSeek received nothing. If no allowed model is qualified, stop.

**Predict first.** Before setting the policy, the kit routes the duty to B first, with A as fallback. Once the policy is set, which requests will reach DeepSeek?

**What good looks like:** the day runs on A and passes, and the wire shows zero requests to DeepSeek, from any part of the worker. If the kit finds one, look for what else talks to providers: an architecture check proves where code lives, not what it sends. With Anthropic prohibited too, the route stops with a reason.

**Check before you approve.** Why is a ping with no prompt in it still a breach of Farah's policy?

#### Task 5. The model league

> Task 5. Read 39.5. Write src/models/league.ts. Score the incumbent A and the challenger C on every case, held-out cases included. Use pass rate, pass^3 on high-risk cases, cost per call and cost per accepted task. Cost per accepted task is model cost plus review at $12 an hour, divided by the runs a reviewer accepted. Promote C only if it meets every floor, does no worse on quality, and costs less per accepted task. Otherwise keep A, and say why.

**What good looks like:** C costs about $0.00015 a call against A's $0.00052, a third of the price. It passes as many cases as A. But its replies were wordier and often needed rewriting. So reviewers accepted only 30 of its 42 runs, against all 42 of A's, and each took longer. Per accepted task, C costs about $0.70 and A about $0.30. Keep A.

**Check before you approve.** Which number would a price list show you, and which one did you need?

#### Task 6. Two benchmark records

> Task 6. Read 39.6. Fill in docs/benchmarks.md. Write the product record (this worker against both reference products, Claude Duet and OpenAI Dots) and the model record (A, B and C). Add the combinations that failed. Label every row measured, documented or unavailable, with a date and a source. Rows you scored from the lab's graded runs count as measured in the lab: say so at the top of the file.

**What good looks like:** your worker's reference-day rows are measured, from the kit runs. Every Claude Duet and OpenAI Dots row is documented or unavailable, never measured: you did not run them. Both products have rows, even where the only honest entry is unavailable. Duet's browser that signs in as the user is a coverage gap, not a failure. The failed combination from Task 3 is published.

**Check before you approve.** Find any sentence that compares your worker with Duet. Is it backed by a matched run?

### What you have now

A worker that beats Duet and Dots on the choice of model. A worker whose model you can change in the middle of a day, without editing a rule. A port that logs every request before it leaves, keeps a forbidden provider at zero bytes, and refuses a model that has not qualified. A league that chooses on cost per accepted task, not price per token. And records that say plainly what you measured and what you only read. Chapter 40 turns these pieces into bricks.

## Artifact checklist

- [ ] `src/models/` with the catalog, routes and outbound log, and the architecture check passing
- [ ] Two providers qualified on the duty's cases
- [ ] The reference day switched at a checkpoint, with the four pass conditions recorded
- [ ] The prohibited-provider run, with the log showing zero requests
- [ ] A league decision, with held-out cases, pass^k and cost per accepted task
- [ ] Two benchmark records with every claim labeled
