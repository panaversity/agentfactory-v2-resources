# Task 5. Change one model

Recorded results (`npm run golden`, `MODEL=economy npm run golden`):

| Model | Right | Input tokens | Output tokens | Cost |
| --- | --- | --- | --- | --- |
| Claude Haiku 5.5 | 5 of 5 | 13,000 | 225 | $0.001412 |
| Economy (Qwen 3.7 Flash, short tier) | 4 of 5 | 13,000 | 225 | $0.000419 |

The economy model posts G5, the PO mismatch, instead of sending it to a person.

**In review minutes.** Use the review numbers in 32.3 for a medium worker: if one invoice in five that needs a person is missed, multiply the medium worker's monthly exceptions by one fifth, then by the minutes it takes a person to find and reverse a wrong post. The saving on tokens is real, but a wrong payment costs more than a month of tokens. That is why Lab 33's mismatch rule lives in code, not in the model.
