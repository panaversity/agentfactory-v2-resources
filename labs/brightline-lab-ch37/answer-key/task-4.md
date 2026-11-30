# Task 4. Sensitivity and price

`solution/src/sensitivity.ts`, `solution/src/price.ts` and `solution/tests/contribution-report.test.ts`. `npm run report` prints:

| Case | Acme, change | Lahore Foods, change |
| --- | --- | --- |
| Review at 5% | +$9.00 | +$5.40 |
| Review at 10% | $0.00 | −$3.60 |
| Review at 20% | −$18.00 | −$21.60 |
| All work on Claude Haiku | +$1.25 | +$0.14 |
| Context in the next price tier | −$6.72 | −$1.48 |

| Price floor | Acme | Lahore Foods |
| --- | --- | --- |
| at 50% margin | $58.67 | $41.09 |
| at 70% margin | $97.78 | $68.48 |

**Your prediction.** The case that hurts Lahore Foods most is review at 20%: it reviews 8% today, so the jump is bigger than Acme's, and people's time is its largest line.

**The trap.** "All work on Claude Haiku" looks slightly cheaper for both. That is only because it moves the exceptions from Sonnet to Haiku, and Haiku scores 0.75 on exceptions, below the 0.95 minimum from Lab 35. A sensitivity table shows money, not quality. Say so next to the number.
