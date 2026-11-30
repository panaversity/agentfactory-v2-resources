# Task 5. Wait, reject, expire

```
npm run send -- "Pay invoice INV-2111" a1     # copy the link it prints
npm run send -- "Pay invoice INV-2115" a2
npm run send -- "Pay invoice INV-2131" a3
```

Answer `a1`'s link with `{"approved": true}`, and `a2`'s with `{"approved": false, "reason": "PO is on hold"}`, for example:

```
curl -X POST "http://localhost:8787/approve?token=..." -d '{"approved":false,"reason":"PO is on hold"}'
npm run advance -- 3d a3
```

- `a1`: posted once.
- `a2`: the reply is "Not posted. The invoice was rejected by ana.morales: PO is on hold."
- `a3`: not posted; its approval's status is `expired; flagged for a person`.

**Clicking the first link again** gives `{"error": "link already used"}`. The reviewer sees that the link was used, and nothing is posted a second time.
