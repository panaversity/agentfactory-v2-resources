# Platform spec, release 35.1

## Job
Run AP workers for more than one client company on one platform. Each company sees only its
own workers, conversations, files and data. Each worker acts only inside its role contract.

## Where the tenant comes from
Only from trusted code: the signed-in user's row in `users`, or the assignment record that
bound a conversation. Never from a request body, a URL, a tool argument or a model's output.

## Tables
tenants (with allowed regions), users, contracts, platform_workers, worker_versions,
assignments (unique per tenant and caller's key), usage, decisions, model_registry.
Every table that holds client data has tenant_id.

## Lifecycle
active -> suspended -> active; active or suspended -> retired (final).
Suspending revokes the worker in its coordinator: no new assignments, and an open
conversation stops at its next consequential step. A new version applies to new
assignments only.

## Tenants
| Tenant       | Regions      | Payment limit per invoice | Per day  | Approval over |
| ------------ | ------------ | ------------------------- | -------- | ------------- |
| acme         | us only      | $5,000                    | $25,000  | $500, by ap-manager |
| lahore-foods | any          | $2,000                    | $8,000   | $500, by ap-manager |

## Model routing
Activities: extract (minimum 0.90), judge (0.85), exception (0.95). Choose the cheapest
active model that the tenant's regions and the data class allow and that scores at or above
the minimum. Fallbacks come from the same list. If every allowed model fails: refuse and
escalate to a person. Context budgets: extract 4,000 tokens, judge 16,000, exception 32,000.

## Failure tests
1. An Acme user cannot list, start or suspend a Lahore Foods worker (404, recorded).
2. A suspended worker refuses new assignments and stops at its next consequential step.
3. A new worker version does not change a conversation already running.
4. The same assignment sent twice creates one assignment.
5. Every model call in a run has a usage row with the tenant, worker, assignment and correlation IDs.

## Deletion
Follow the lineage from the assignment: Postgres rows, R2 files under tenant/assignment/,
Workflow instances, the coordinator's reservations, the conversation's Durable Object.
The ledger keeps that a payment happened, with no conversation content. A separate proof
searches every store and lists what it cannot search (AI Gateway logs).
