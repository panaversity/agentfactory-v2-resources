# Task 4. Zero bytes to a prohibited provider

`setPolicy` and `route` in `solution/src/models/index.ts`. `route` removes prohibited providers first, then models that cannot give structured output, then uses the routed models in order. Only if none of them is left does it take the cheapest qualified, allowed model. If there is none, it stops with a reason.

**Prediction.** With the route B then A, and DeepSeek prohibited: the day's model steps go to A. If the warm-up still runs, it sends a `ping` to DeepSeek at 07:30, as Lahore Foods. That one request breaks the policy.

**Why a ping is a breach.** It tells DeepSeek that Lahore Foods is a Brightline customer and when its worker starts its day, and it uses a key for a provider the customer has forbidden. Farah wrote "including tests and health checks". Zero bytes means zero requests.

**With Anthropic prohibited too**, the only allowed provider is Alibaba Cloud, and Task 2 qualified only A and B, so no allowed model is qualified for this duty. `route` returns `{ ok: false, reason: "no allowed, qualified model for supplier-payments; stopped, ask the owner" }`.
