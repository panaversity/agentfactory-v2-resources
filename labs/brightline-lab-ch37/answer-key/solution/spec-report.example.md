# spec-report.md (one answer)

## Monthly contribution statement, per worker
- Source: the month's usage rows (`fixtures/economics/usage-2026-11.json`),
  for one worker. Each row has a kind: model, runtime, process, review,
  other or learning. Labs 35 and 36 added the column; this month uses all six.
- Revenue: $100 a month for Acme's worker (`ap-acme`), $80 for Lahore
  Foods' (`ap-lahore-foods`), from `fixtures/economics/revenue.json`.
- Lines: revenue; doing the work (models, runtime, processes, review,
  other); Contribution I; learning; Contribution II; margin.
- Each usage row is counted once: two rows with the same `callId` are one
  call. A row with no kind, or an unknown kind, stops the report.
- Learning is decided by what the row is, not only by its kind: a row from
  the `dreaming` or `evaluate` Workflow, or a `reflect` call, is learning.
  If its kind says otherwise, the report says "misfiled".
- Money is stored and added as integer nano-dollars (billionths of a
  dollar), never as floats. Amounts are read from their decimal strings.
- Billed amounts, not list prices: the month's model rows, for every worker,
  each call once, are compared with the provider bill
  (`fixtures/economics/bill-2026-11.json`). The difference is shown per
  provider.
- Also: attempted and accepted assignments, verified autonomy rate
  (accepted with no correction, over attempted), cost per accepted
  assignment, review minutes. Outcomes come from
  `fixtures/economics/outcomes-2026-11.json`.
- Every finding (duplicate, misfiled, warning) is a sentence in the report.

## Failure tests
1. A model call recorded twice (a retry) is counted once.
2. A dreaming run appears under learning, never under doing the work.
3. Summing 1,000,000 calls of $0.0000005 gives exactly $0.50.
4. A month's model total differs from the provider bill by more than 2%:
   the report shows a warning, not a silent total.

## Sensitivity (Task 4)
- Start from the worker's measured statement. Change one assumption at a time;
  use `model.ts` only for prices and formulas.
- Review at 5%, 10% and 20%: replace the measured review rows with
  `humanCost` at that rate (3 minutes, $12 an hour).
- All work on Claude Haiku: reprice every work model row from its tokens.
- Context in the next price tier up: Haiku's long-prompt price, Qwen's medium tier.

## Price
- Price floor = variable cost (doing the work plus learning) / (1 − margin),
  at 50% and 70%.
