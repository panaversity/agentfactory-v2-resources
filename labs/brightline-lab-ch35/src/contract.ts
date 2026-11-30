// Lab 34: the role contract's rules that code checks. Change them here, and in spec-reconcile.md.
export const CONTRACT = {
  workerId: "brightline-ap",
  // Who may approve a month-end report, per client company.
  reportReviewers: { acme: ["ana.morales"], "lahore-foods": ["ana.morales"] } as Record<string, string[]>,
  escalateTo: "ana.morales.manager",       // when no review arrives in time
  reviewWaitDays: 7,                       // 7 calendar days covers 5 working days
  modelBudgetUsd: 0.5,                     // for the model step of one reconciliation
  monthlyModelBudgetUsd: 20,               // for the whole worker (the coordinator)
  lockTtlMs: 60_000,                       // a lock expires if its holder dies
};

// The client companies, with the time zone their month-end runs in.
export const CLIENTS = [
  { id: "acme", timeZone: "America/Chicago" },
  { id: "lahore-foods", timeZone: "Asia/Karachi" },
];
