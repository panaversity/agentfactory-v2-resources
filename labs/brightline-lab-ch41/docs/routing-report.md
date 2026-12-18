# Routing report, release 35.1

Measured with `npm run routing` on the recorded answers. Prices are the lab's, from `model.ts`.

## Acme (US only)

| Activity | Model | Right | Cost per call |
| --- | --- | --- | --- |
| Extract | claude-haiku-5-5 | 8/8 | $0.000400 |
| Judge | claude-haiku-5-5 | 7/8 | $0.001700 |
| Exception | claude-sonnet-5-5 | 4/4 | $0.055000 |
| Match by rule | no model | rule | $0 |

## Lahore Foods (any region)

| Activity | Model | Right | Cost per call |
| --- | --- | --- | --- |
| Extract | qwen3.7-flash | 8/8 | $0.000116 |
| Judge | claude-haiku-5-5 | 7/8 (Qwen scores 0.75, below 0.85) | $0.001700 |
| Exception | claude-sonnet-5-5 | 4/4 | $0.055000 |
| Match by rule | no model | rule | $0 |

## A month of 300 invoices

| | Routed | All-Haiku |
| --- | --- | --- |
| Acme, everything | $1.54 | $0.70 |
| Lahore Foods, everything | $1.45 | $0.70 |
| Acme, without the 24 exceptions | $0.22 | $0.63 |
| Lahore Foods, without the 24 exceptions | $0.13 | $0.63 |

**What surprised us.** Routed costs more than all-Haiku in total. All-Haiku is cheaper only
because it handles the exceptions below the 0.95 minimum (Haiku scores 0.75 on them). Like for
like, without the exceptions, routing costs about a third. Acme costs more than Lahore Foods
because its data rule keeps extraction off the cheaper Singapore model.

## Open risks
- AI Gateway logs were not searched by the deletion proof. Retention is set to 7 days.
