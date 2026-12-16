# Task 10. Work nobody assigned

`solution/src/ambient/discover.ts`, `"proposed"` and `proposedBy` in `solution/src/ambient/duty.ts`, and two tables (`discovered`, `duty_proposals`) in the migration.

- Discovery reads only the sources of the company's active duties: `ap_mail`, `bank_feed`, `payment_run`, `calendar`. The three `hr_mail` lines about salary advances look like a pattern in payroll week, but no duty watches that mailbox, so they are never read and never cited.
- Follow-ups at 20 November 07:30: Ravi Packaging's question (17 November) has had no answer for more than two working days, so it becomes a task in the brief, not an alert. Sunrise Mills' question was answered the same day. Metro Flour's (19 November, 16:00) is only one working day old.
- The pattern: a Metro Flour bill of 50,000 or more fell due within three days of payroll in September (MF-2104, 76,000), October (MF-2188, 81,000) and November (MF-2240, 79,500). Three months, so the worker proposes `payroll-week-bills`: stored with status `proposed`, `proposedBy: "worker"`, owner Farah, target level 1, and six event IDs as evidence. Sunrise Mills' 58,000 bill is due on 20 November, far from payroll, so it is not part of the pattern.
- No address points at the proposed duty and `runDay` skips anything not active, so it cannot wake.
- Running discovery again finds nothing new: the follow-up is keyed in `discovered`, and an open proposal blocks another of the same kind.
- Ayesha cannot decline it; Farah can, until 1 February 2027. On 20 December nothing is proposed. On 2 February the worker may ask again; Farah accepts, and the duty becomes active at level 1, Observe.
- `stats`: made 2, accepted 1, declined 1.

Your thresholds may differ (50,000, three days, three months, two working days). What counts is that each is a named constant with a reason, and that the kit's facts still come out the same.
