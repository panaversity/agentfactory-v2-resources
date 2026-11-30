# Task 5. Measure each route

`solution/tests/routing.test.ts` prints the numbers; `solution/docs/routing-report.md` is the report.

| Tenant | Extract | Judge | Exception | Month, routed | Month, all-Haiku |
| --- | --- | --- | --- | --- | --- |
| Acme | Haiku, 8/8 | Haiku, 7/8 | Sonnet, 4/4 | $1.54 | $0.70 |
| Lahore Foods | Qwen, 8/8 | Haiku, 7/8 | Sonnet, 4/4 | $1.45 | $0.70 |

**The result you may not expect:** routed costs more than all-Haiku. All-Haiku is cheaper only because it handles the 24 exceptions with a model that scores 0.75, below the 0.95 minimum: about one in four exceptions handled wrongly. Like for like, without the exceptions, routing costs $0.22 (Acme) and $0.13 (Lahore Foods) against $0.63. Write both comparisons in the report. Do not report only the one that looks good.

Acme costs more than Lahore Foods because its US-only rule keeps extraction on Haiku. Clear matches cost nothing: a rule matches them.

**Which route would you change if one activity scored below its minimum?** Use Chapter 32's review cost. For Lahore Foods' judge, Qwen is about $0.0012 a call cheaper than Haiku, about $0.07 a month at 57 unclear invoices. Qwen gets 2 of 8 wrong against Haiku's 1 of 8. One more wrong answer in eight is about 7 more a month; at even a few minutes of a person's time each, that costs far more than $0.07. Keep Haiku.
