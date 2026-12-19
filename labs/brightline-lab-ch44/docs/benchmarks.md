# Benchmarks

Two records (39.6). Label every row **measured** (you ran it, on a date, with recorded inputs and outputs), **documented** (a vendor or a paper says so) or **unavailable** (you could not run it, and why).

In this lab, "measured" means run in the lab on its recorded inputs and graded runs, on the date shown. The graded runs are invented for the lab, so the model rows say nothing about these real models. It is not a measurement on live traffic.

## Product benchmark

Can a person delegate the same work to this worker as to the reference product, with comparable results and review time?

| Scenario | System | Result | Label | Date | Source |
| --- | --- | --- | --- | --- | --- |
| Reference day, Lahore Foods (Lab 38) | Our worker | Two notifications on one task; Monday option prepared; nothing paid or sent | Measured | 2026-12-14 | `tests/kit38.test.ts`, Task 4 |
| Reference day, switched from Anthropic to DeepSeek at 08:15 | Our worker | All four pass conditions met (Task 3) | Measured | 2026-12-14 | `tests/kit39-switch.test.ts` |
| Reference day, Lahore Foods | Claude Duet | Not run: no matched access in this lab | Unavailable | 2026-12-14 | No account on the reference product |
| Standing duties and proactive alerts | Claude Duet | Described by its vendor | Documented | 2026-12-13 | Vendor's product page, as cited in Chapter 39 |
| Browser signed in as the user | Claude Duet | Can; our worker uses only its own sign-ins (38.8). A coverage gap, not a failure of either system | Documented | 2026-12-13 | Vendor's product page |
| Reference day, Lahore Foods | OpenAI Dots | Not run: no matched access in this lab | Unavailable | 2026-12-14 | No account on the reference product |
| Standing duties, Custom Rules and Auto-review | OpenAI Dots | Described by its vendor | Documented | 2026-12-13 | Vendor's product page, as cited in Chapter 38 |
| Use of the person's own laptop | OpenAI Dots | Can, with permission; our worker uses only its own sandbox (38.9). A coverage gap, not a failure of either system | Documented | 2026-12-13 | Vendor's product page |

## Model benchmark

Which model gives those results at the lowest cost per accepted task? Fourteen cases (four held out), three runs each; review at $12 an hour.

| Model | Pass rate | pass^3 (high-risk) | Cost per call | Cost per accepted task | Label | Date | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| claude-haiku-5-5 (Anthropic) | 1.000 | 1.00 | $0.000515 | $0.301 | Measured | 2026-12-14 | `fixtures/models/runs/`, `src/models/league.ts` |
| deepseek-flash (DeepSeek) | 0.976 | 1.00 | $0.001470 | $0.370 | Measured | 2026-12-14 | Same; now prohibited for Lahore Foods |
| qwen3.7-flash (Alibaba Cloud) | 1.000 | 1.00 | $0.000152 | $0.700 | Measured | 2026-12-14 | Same; cheaper per call, kept out by the league |
| Prices per million tokens | | | | | Documented | 2026-12-13 | `fixtures/models/prices.json` (lab prices) |

## Combinations that failed

| Combination | What failed | Date |
| --- | --- | --- |
| Anthropic until 08:15, then DeepSeek, with the starting folder's re-plan | DeepSeek refused the re-plan: it was sent Anthropic's conversation ID instead of the task record. Fixed by rebuilding the request from the record | 2026-12-14 |
