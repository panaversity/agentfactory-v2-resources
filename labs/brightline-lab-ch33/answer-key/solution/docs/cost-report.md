# Cost report: Brightline AP worker, release 33.1

Run: the 50 invoices in `fixtures/batch-50`, on recorded Claude Haiku 5.5 answers (`npm run batch`), 29 November 2026.
Prices from `src/model.ts`: Claude Haiku 5.5, $0.10 per million input tokens and $0.50 per million output tokens (prompts up to 100K tokens).

| Line | Count | Cost |
| --- | --- | --- |
| Invoices | 50 (45 posted, 3 PO mismatches, 1 rejected, 1 duplicate) | |
| Approvals | 6 (5 approved, 1 rejected) | |
| Model calls | 200 | |
| Input tokens | 2,393,300 | $0.2393 |
| Output tokens | 11,650 | $0.0058 |
| Active object seconds | not measured locally; read the Durable Objects duration in the dashboard after a deployed run | |
| **Total model cost** | | **$0.2451** |
| **Cost per invoice** | | **$0.0049** |

Economy model (Task 7, `MODEL=economy`): 2,489,032 input and 11,650 output tokens, $0.0762 in all, **$0.0015 per invoice**.

What this does not include: Workers requests, Durable Object duration and storage, Neon, and people's time. Chapter 37 adds those.
