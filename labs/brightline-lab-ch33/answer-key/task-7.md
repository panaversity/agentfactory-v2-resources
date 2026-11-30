# Task 7. Port it to an economy model

```
MODEL=economy npm test
MODEL=economy npm run golden
MODEL=economy npm run batch
```

- Every failure test passes, unchanged: they test your code, not the model.
- The golden questions: 4 of 5 on the recorded economy answers (G5, the PO mismatch, is posted instead of sent to a person), against 5 of 5 on Haiku. The test passes at 4. That one miss is the quality cost you weigh against the saving.
- The 50 invoices: 200 calls, 2,489,032 input tokens (the economy model counts about 4% more for the same text), 11,650 output.
- Priced at the economy model's short tier: $0.0747 input + $0.0015 output = **$0.0015 per invoice**, about a third of Haiku's $0.0049.

**The diff.** Only the `MODEL` setting changed. If Claude Code changed a tool, a prompt or a fixture, the port is not a port: revert it.
