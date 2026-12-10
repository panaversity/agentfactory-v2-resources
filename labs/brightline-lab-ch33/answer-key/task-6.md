# Task 6. Price 50 invoices

The reference numbers, from `npm run batch` on recorded Claude Haiku 5.5:

| Line | Value |
| --- | --- |
| Invoices | 50: 45 posted, 3 PO mismatches, 1 rejected, 1 duplicate |
| Approvals | 6 (5 approved, 1 rejected) |
| Model calls | 200 |
| Input tokens | 2,393,300 |
| Output tokens | 11,650 |
| Input cost | $0.2393 |
| Output cost | $0.0058 |
| **Cost per invoice** | **$0.0049** |

Your numbers will differ if your spec differs, and a live run differs again. The 33.7 table in the book uses the paper's larger prompt (about 120K tokens per invoice, about $0.017). The recorded prompt here is about 48K tokens per invoice. Both are estimates: the method is what you keep.

**Active object time.** It does not rise while an approval waits. A waiting conversation is a Pi sleep and an alarm: the object is evicted and costs nothing until the answer or the deadline wakes it. Read the Durable Objects duration in the Cloudflare dashboard the next morning.

**Secrets.** Before `npx cf deploy`, `APPROVAL_SECRET` and `DATABASE_URL` are set with `npx cf workers secrets update`, and a search of the folder finds neither value.

An example report is in `solution/docs/cost-report.md`.
