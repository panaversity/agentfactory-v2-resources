# Task 3. The router

**What good looks like:** the six router tests in `solution/tests/router.test.ts` pass.

**Where the fallbacks come from:** the same filtered list as the primary: active, in the tenant's regions, allowed for the data class, scored at or above the minimum, cheapest first. For Acme's extraction that is Haiku, then Sonnet. The Singapore and China models never appear, so a fallback can never break Acme's data rule.

`gatewayPlan` turns the route into the AI Gateway request: the primary, then each fallback, each with the correlation metadata. The Gateway tries them in that order and never adds a model. If your gateway configuration lists a fallback that the router did not choose, the router's filter does not protect you.

When every allowed model fails, `callRouted` records a deny with "escalated to a person" and returns. It never tries a model outside the list.

**A note on scope.** In the lab, routing drives the routing report (Task 5) and the router library. The Workflow's model step from Lab 34 still uses the worker's model setting. Wiring the router into that step is a good extension; the tests do not require it.

Reference: `solution/src/router.ts`.
