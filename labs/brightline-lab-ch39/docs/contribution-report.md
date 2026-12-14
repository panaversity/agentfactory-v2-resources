# Contribution report, November 2026

Measured with `npm run report` on the recorded month (`fixtures/economics/`). Revenue: $100 a month for Acme's worker, $80 for Lahore Foods'. Money is added as integer nano-dollars and rounded only for display.

## What the report found

- **Two duplicate rows.** `u03867` and `u03868` repeat calls `c00011` and `c00501` (retries recorded twice). Each is counted once.
- **One misfiled dreaming run.** Lahore Foods' three dreaming calls were recorded as `model`. They are counted under learning.
- **The bill agrees.** Anthropic billed $4.60 against $4.67 at list prices (−1.54%, prompt caching). Alibaba Cloud billed $0.47 against $0.4722 (−0.47%, rounding to the cent). Both are within 2%, so there is no warning.
- **One assignment by hand.** `corr-ac002`, an unclear invoice, has four conversation calls ($0.00488), one extract call ($0.0004), one judge call ($0.0017) and one runtime row ($0.001152). By hand that is $0.008132, the same as the report.

## Task 3. The statement

| Line | Acme | Lahore Foods |
| --- | --- | --- |
| Revenue | $100.00 | $80.00 |
| Models | $3.00 | $1.89 |
| Runtime | $0.35 | $0.35 |
| Processes | $0.02 | $0.02 |
| People reviewing | $18.00 | $14.40 |
| Other running costs | $1.80 | $1.80 |
| **Contribution I** | **$76.83** | **$61.55** |
| Learning | $6.17 | $2.09 |
| **Contribution II** | **$70.67** | **$59.46** |
| Margin | 70.7% | 74.3% |
| Accepted / attempted | 285 / 300 | 288 / 300 |
| Verified autonomy rate | 78.3% | 83.3% |
| Cost per accepted invoice | $0.103 | $0.071 |
| Review minutes | 90 | 72 |

1. **Contribution I and II.** Acme: $76.83 and $70.67. Lahore Foods: $61.55 and $59.46.
2. **The biggest cost of doing the work** is people reviewing, for both companies: $18.00 of Acme's $23.17, and $14.40 of Lahore Foods' $18.45. Models are the second line, far behind. Most of the learning line is people too: approving three improvements cost Acme $6.00 of its $6.17.
3. **Why Acme's model line is higher.** Acme's data must stay in the US (Chapter 35's data rule), so its conversations and extraction run on Claude Haiku. Lahore Foods allows any region, so the same work runs on Qwen at about a third of the price. Both send unclear cases to Haiku and exceptions to Sonnet.

## Task 4. Sensitivity and price

One assumption changed at a time, on the measured month. Review cases use `model.ts`'s formula: 3 minutes a check at $12 an hour.

| Case | Acme, Contribution II | Change | Lahore Foods, Contribution II | Change |
| --- | --- | --- | --- | --- |
| Measured | $70.67 | | $59.46 | |
| Review at 5% | $79.67 | +$9.00 | $64.86 | +$5.40 |
| Review at 10% | $70.67 | $0.00 | $55.86 | −$3.60 |
| Review at 20% | $52.67 | −$18.00 | $37.86 | −$21.60 |
| All work on Claude Haiku | $71.92 | +$1.25 | $59.60 | +$0.14 |
| Context in the next price tier | $63.94 | −$6.72 | $57.97 | −$1.48 |

**What it says.** The review rate moves Contribution II more than either other case, for both workers. Doubling review to 20% costs Acme $18 and Lahore Foods $21.60. Lahore Foods is hit harder because it reviews only 8% today, so 20% is a bigger jump.

**A trap in "all work on Haiku".** It looks slightly better for both workers, but only because it moves the exceptions from Sonnet to Haiku, and Haiku scores 0.75 on exceptions, below the 0.95 minimum. For Lahore Foods it also moves conversations from Qwen to the dearer Haiku. The money is real; the quality loss is not in this table.

**Price floor.** The lowest price that leaves a margin over the variable cost (doing the work plus learning):

| | Acme | Lahore Foods |
| --- | --- | --- |
| Variable cost | $29.33 | $20.54 |
| Floor at 50% margin | $58.67 | $41.09 |
| Floor at 70% margin | $97.78 | $68.48 |

Acme's $100 clears the 70% floor by only $2.22. One more approval-heavy month, or review at 12%, would take it below.

## Task 5. Against the Lab 32 memo

In Lab 32 the estimate for this worker on the Pi hybrid setup was: models $7.79, people reviewing $18.00, learning $7.66, Contribution II $64.40. Measured on Acme's month, the models cost $3.00, review $18.00 (the same policy), learning $6.17, and Contribution II is $70.67. The estimate assumed 10 model calls of 12,000 input tokens per invoice; the measured worker makes five or six, and the rule-based match and the code tool need no model at all. **The number that surprised us most is the learning line:** it is almost all a person's time approving improvements ($6.00 of $6.17), not model tokens. Cheaper models would barely change it; fewer, better-grouped approvals would.
