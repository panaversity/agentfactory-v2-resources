// Lab 33 answer key: the rules from spec.md, in one place. Change them here, and in spec.md.
export const POLICY = {
  approvalOverUsd: 500,       // an invoice over this needs approval
  reviewer: "ana.morales",    // the only person who may answer
  waitDays: 3,                // after this, no payment; flag for a person
  maxTurns: 12,               // model turns per invoice
};
