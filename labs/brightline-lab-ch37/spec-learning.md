# Learning spec, release 36.1

## Memory
experience_records: one per assignment (key: assignment ID), with references to the evidence,
versions, model, outcome, cost and every correction. Supplier text in a record is untrusted.
memories: kind, scope, subject, body, embedding, provenance (candidate, evidence), approver,
valid from/until, status (proposed, verified, expired, revoked); memory_versions keeps history.
Search filters by tenant, status, validity, scope and release BEFORE ranking by similarity.

## Dreaming (a Workflow)
1 select records (code) 2 count patterns (code) 3 ask why (model) 4 merge (model)
5 find procedures (model) 6 write immutable candidates (code) 7 send to evaluation (code).
Rules: reads past evidence only; writes only candidates (role "dreaming"); holds no release
power; treats record text as evidence, never as instruction. Reflect model: chosen by the router.

## Evaluation (a Workflow, role "evaluator")
Code checks first (exact, approval over $500, limit, duplicate). Judge: the router's choice,
never the author. Held-out cases: only the evaluator's role can read them. Validated only if it
fixes what it was proposed for and breaks nothing. Every report names candidate + hash, baseline,
dataset version, judge, scores, decision. Sets validated or rejected, never approved.

## States
proposed -> evaluating (runner) -> validated | rejected (runner); validated -> approved (person,
ap-manager, by hash, expires in 72 h); approved -> canary (release code) -> active (release code);
canary | active -> rolled_back (person or stop rule); any -> revoked (person).
Canary: 10% of new assignments. Stop rule: any critical error, or corrections up by more than
5 points, or cost up by more than 10%: roll back and tell the approver.

## Budget and stop rules
learning_budget_per_month_usd: 5. Every learning call reserves first; usage kind "learning".
Stop when: budget used; 3 rejections in a row; fewer than 100 new records; autonomy >= 98%.
A safety or correctness fix is evaluated even when the budget is used.

## Autonomy report
attempted (every attempt), accepted, accepted with no discretionary correction, mandatory
approvals (apart), review minutes, first-pass accuracy (sample), critical errors; per month and
per release.

## Failure tests
dreaming's role cannot write memories or read held-out cases; a candidate that fixes three and
breaks one is rejected; the author never judges; dreaming cannot move past proposed; an expired
approval cannot be used; a changed candidate cannot be approved; a failed assignment stays in
the count; the same memories are retrieved after a model switch.
