# Deploying the Brightline AP connector and its sign-in server

The runbook for the sign-in server and both connectors. Written with Claude Code in Lab 17, Task 18d, and extended in Lab 18, Task 20. Every command here is run by a coding agent, with a person approving each one. Read it before any deploy.

## Where it runs

| Environment | Sign-in server | TypeScript connector | Python connector | Who deploys |
| --- | --- | --- | --- | --- |
| Your computer | `npm run dev:auth`, `http://127.0.0.1:8719` (issuer `/api/auth`) | `npm start` or `npm run dev` in `servers/ap-ts`, `http://127.0.0.1:8717/mcp` | `http://127.0.0.1:8718/mcp` | A coding agent, and you approve |
| Staging | `brightline-auth-staging.<subdomain>.workers.dev`, database `brightline-auth-staging` | `brightline-ap-ts-staging.<subdomain>.workers.dev/mcp` | `brightline-ap-py-staging.<subdomain>.workers.dev/mcp` (not run by the authors) | `deploy.yml`, on every merge to `main` |
| Production | `brightline-auth.<subdomain>.workers.dev`, database `brightline-auth` | `brightline-ap-ts.<subdomain>.workers.dev/mcp` | `brightline-ap-py.<subdomain>.workers.dev/mcp` (not run) | `deploy.yml`, run by hand by a person with target `production`, after staging passed |

Each environment's sign-in server makes tokens only for that environment's connectors (`MCP_RESOURCE`, `MCP_RESOURCE_PY`), and each connector trusts only its own environment's sign-in server (`AP_ISSUER`, and the `AUTH` service binding through which it fetches the public keys). A staging token at production gets 401. The settings live in `servers/auth/wrangler.jsonc` (`env.staging`, `env.production`) and `servers/ap-ts/wrangler.jsonc` (top level is production, `env.staging`). Replace `your-subdomain` and each `REPLACE-WITH-…-DATABASE-ID` once (field guide F8, steps 3 and 7). `npm run check:deploy` lists anything still a placeholder, and every deploy script refuses an environment that holds one.

**Order, always:** the sign-in server's migrations, then the sign-in server, then the connector. The connector's settings name the sign-in server, and a migration must work with both the old code and the new (see "Rollback").

## Secrets

Nobody types or reads them. A coding agent runs the scripts below, and the secrets go from git-ignored files straight to the commands that need them.

| Secret | Held by | Made by | Sent with |
| --- | --- | --- | --- |
| `AP_HANDLE_KEY` (seals page handles) | each connector, per environment | `npm run keys -- --deploy`, in `.secrets/<env>.env` | `npm run secrets:staging`, `npm run secrets:production` (from `servers/ap-ts`) |
| `BETTER_AUTH_SECRET`, `AUTH_ADMIN_KEY` | the sign-in server, per environment | `npm run keys -- --deploy`, in `.secrets/auth.<env>.env` (and the admin key again in `.secrets/admin.<env>.env`, for the tenant scripts) | `npm run secrets:auth:staging`, `npm run secrets:auth:production` |
| The CI client's ID and secret | GitHub, and `.secrets/ci.<env>.env` for `npm run conformance:<env>` | `npm run client:ci -- --env <env>`, into `.secrets/github.env` | `gh secret set -f .secrets/github.env` |
| `CLOUDFLARE_API_TOKEN` | GitHub | a person, in the Cloudflare dashboard, into `.secrets/cloudflare-token` | `gh secret set CLOUDFLARE_API_TOKEN < .secrets/cloudflare-token` |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub | a person copies it from the Cloudflare dashboard (Workers & Pages, Account Details, Account ID) | a person, in their own terminal: `gh secret set CLOUDFLARE_ACCOUNT_ID`, pasting it when asked, never into a chat |

Never send `.secrets/<env>.env` to the sign-in server or `.secrets/auth.<env>.env` to the connector: `wrangler secret bulk` sends every line of a file. `AP_TEST_SIGNING_KEY` and `AP_TRUST_TEST_ISSUER` are never deployed: `npm run check:deploy` fails if either appears in any `wrangler.jsonc`.

To check a deployed environment from your computer: `npm run conformance:staging` (or `:production`). It reads `.secrets/<env>.urls.env`, which holds `CONFORMANCE_URLS=ts=https://…/mcp`, `AP_ISSUER=https://brightline-auth-<env>.<subdomain>.workers.dev/api/auth` (production: `brightline-auth.…`) and `AUTH_URL=https://…` (the sign-in server, for the tenant scripts), and `.secrets/ci.<env>.env` from `client:ci`.

## A normal change

1. Pull request, reviewed, `ci.yml` green: the tests, the type checks, the sign-in server's tests, conformance with two local copies of each connector, and `check:deploy`.
2. Merge to `main`. `deploy.yml` checks the settings, applies the sign-in server's migrations to staging, deploys the sign-in server, deploys the connector, and runs the conformance suite against staging with a token from the staging CI client.
3. A person checks that the staging run passed, then runs the workflow by hand (Actions, deploy, Run workflow, target `production`). The same steps run against production.

## The sign-in server and its migrations

- **Make a migration:** change `servers/auth/src/auth.ts`, then `npm run generate:next` in `servers/auth`, which writes only the change, and `npx wrangler d1 migrations create brightline-auth <name>` with that SQL pasted in. Test it locally (`npm run migrate:local`, then `npm run test:auth`).
- **Apply it:** staging and production only through `deploy.yml` (`npm run migrate:auth:staging`, `npm run migrate:auth:production`), never with a `wrangler d1` command of your own. The ask rules show each one first.
- **Look at the data:** only a read-only `SELECT` a person asks for, with `npx wrangler d1 execute brightline-auth-staging --remote --env staging --command "SELECT …"`. SQL against the production database is denied to agents in `.claude/settings.json` and `opencode.jsonc`. Every change to people, roles, companies and keys goes through the admin routes, by the scripts below.

## Rotate the signing key

Do it on a schedule (every 90 days is a sensible start), and whenever someone who could reach the sign-in server's secrets leaves.

1. `npm run signing-key:rotate -- --env staging --reason scheduled`. The sign-in server makes a new key, publishes it at once, and seals every new token with it. The old key stops signing and stays published for a day (`JWT_OPTIONS` in `servers/auth/src/auth.ts`), so tokens it sealed keep working for the 10 minutes they live. Nobody signs in again.
2. Run `npm run conformance:staging`: `0 failed`.
3. The same for production: `npm run signing-key:rotate -- --env production --yes-production --reason scheduled`, then `npm run conformance:production`.

A connector fetches the public keys again when a token names a key it has not seen, at most once every 30 seconds, and every 10 minutes anyway. So for up to 30 seconds after a rotation a connector that has just fetched may refuse a new token with 401. AI apps retry, or sign in again.

## If the signing key leaks

Anyone holding the private signing key can make tokens for any company until the key is gone. Act at once, production first.

1. `npm run signing-key:rotate -- --env production --yes-production --reason leaked`. Every old key leaves the published set, and a new key signs from now on.
2. Redeploy the connector (`gh workflow run deploy -f target=production`, a person approves). A connector keeps the keys it fetched for up to 10 minutes, so until it fetches again it would still accept a token sealed with the leaked key. A new deploy starts with no keys.
3. If the sign-in server's own secrets may have leaked too (the private key is stored encrypted with `BETTER_AUTH_SECRET`), replace them: delete `.secrets/auth.production.env` and `.secrets/admin.production.env`, run `npm run keys -- --deploy`, `npm run secrets:auth:production`, then rotate once more with `--reason leaked`, because the remaining key was encrypted with the old secret. Every person signs in again.
4. Do the same for staging.
5. Check with `npm run conformance:production`, and record what happened.

What it costs: every token sealed with the old key is refused (401), so every AI app refreshes or signs in again. Refresh tokens are not signed and keep working (unless step 3 ran). A scheduled rotation costs nothing, because the old key stays published until its tokens have expired.

## Replace the handle key

Page handles are sealed with `AP_HANDLE_KEY` and live 15 minutes. To replace it without breaking open handles:

1. `npm run keys -- --rotate-handle staging`: in `.secrets/staging.env` the current key becomes `AP_HANDLE_KEY_PREVIOUS` and a new `AP_HANDLE_KEY` is made, printing neither. Then `npm run secrets:staging`. The connector seals new handles with the new key and still opens handles sealed with the old one.
2. After 15 minutes: `npm run keys -- --drop-previous staging`, then `npm run secrets:staging`, and `npx wrangler secret delete AP_HANDLE_KEY_PREVIOUS --env staging` in `servers/ap-ts` (bulk sending never deletes a secret).
3. Production the same way. A handle sealed with neither key gets "page handle expired", which is safe.

## Add a company

1. `npm run tenant:add -- --env staging --company org_x --name "X" --owner "Name <email>" --member "Name <email>=member"`. The fixed id is the same in every environment. A new person's password goes into `.secrets/test-users.staging.env`, never printed.
2. If the company has AP data, add it to `AP_DATA_TENANTS` in both `wrangler.jsonc` files (company id to its folder), through a pull request. Without it, every tool answers "No AP data is connected for X yet."
3. Production: the same, with `--env production --yes-production`.

## Change a role, remove a person, remove a company

- **Change a role:** `npm run tenant:member -- --env <env> --company org_x --email <email> --role auditor`. The person's approvals and refresh tokens for that company are deleted, so their next token carries the new role's scopes.
- **Remove a person:** `npm run tenant:member -- --env <env> --company org_x --email <email> --remove`. Their next refresh is refused. A token they already hold works until it expires, at most 10 minutes.
- **Offboard a company:** `npm run tenant:remove -- --env <env> --company org_x`. No new token for it, its approvals and refresh tokens deleted, and the picker stops offering it. Remove it from `AP_DATA_TENANTS` in a pull request. Deleting its rows and data is Chapter 19's.

## Rollback

- **Workers:** `npx wrangler versions list` shows recent versions, oldest first. `npx wrangler rollback <version-id>` in `servers/ap-ts` (`--env=""` for production) or `servers/auth` (`--env production`). Choose the newest `Secret Change` or a newer version, never an older one: when an agent runs Wrangler it answers yes to every question, including the warning that secrets have changed. Each version keeps the secrets it had, so never roll back past a key change.
- **The database is never rolled back** with a Worker. So every migration adds first (columns, tables) and removes only in a later migration, after no deployed version reads the old shape. If a migration itself is wrong, Wrangler's backup of the migration step is the way back, with a person deciding.

## When something is wrong

- **Watch live requests:** `npx wrangler tail --format pretty --env staging` in `servers/ap-ts` or `servers/auth`. The connector writes one audit line per tool call (company, person, app, tool, outcome, ms), never a token.
- **Error 1102 during sign-in** ("Worker exceeded resource limits"): the password hash used more processor time than the free plan allows (the authors measured about 80 ms locally against the 10 ms limit). Record it in `ports/ch18.md`.
- **The Rate Limiting binding refused at deploy:** remove `ratelimits` from `servers/ap-ts/wrangler.jsonc` in a pull request. The connector then counts in memory, per copy, not across copies (Lab 18, Task 9b). Record it.
- **Stop it:** `npx wrangler delete --env staging`, or `--env=""` for the production connector and `--env production` for the production sign-in server. Always name the environment. Every AI app then fails to connect, which is safe.

## The free plan, and when to leave it

100,000 requests a day for the whole account, 10 ms of processor time per request, 128 MB of memory. D1: 10 databases, 5 million rows read and 100,000 written a day. If sign-in fails with Error 1102 on most attempts, the Workers paid plan raises the processor limit, or a hosted identity service can take over the sign-in: the connector does not change, because it checks standard tokens against standard public keys.

## Python Worker status

Not run by the authors. Record in `ports/ch18.md` whether `uv run pywrangler dev` and `uv run pywrangler deploy --env staging` work on your computer. It also needs a way to fetch the public keys through the `AUTH` service binding, which is not written yet.

## The business database (Chapter 19)

Written with Claude Code in Lab 19, Task 18. One Neon project, `brightline-ap`, with one branch per environment.

| Environment | Neon branch | Hyperdrive configuration | Migrations applied by |
| --- | --- | --- | --- |
| Your computer | `dev` (`.secrets/db.dev.env`) | none: the Node copy connects directly. `wrangler dev` uses `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` | a coding agent, `npm run db:migrate` |
| Each pull request | `pr-<number>`, copied from `staging`, deleted on close | none | `ci.yml` |
| Staging | `staging` | `brightline-ap-staging`, made with `--caching-disabled` | `deploy.yml`, before the Workers |
| Production | `main` | `brightline-ap-production`, made with `--caching-disabled` | `deploy.yml`, run by a person |

**Order, always:** the business database's migrations and `check:roles`, then the sign-in server's migrations, then the sign-in server, then the connector.

**Database secrets.** `DATABASE_URL_OWNER` for each branch is copied by a coding agent from `npx neonctl connection-string` into `.secrets/db.<env>.env` (never printed), and `npm run db:passwords -- --env <env>` adds the loader's and reader's. GitHub gets `NEON_API_KEY` (a secret), `NEON_PROJECT_ID` (a variable), and `DATABASE_URL_OWNER_<ENV>` and `DATABASE_URL_READER_<ENV>` (secrets), written to `.secrets/github-db.<env>.env` by `npm run db:passwords -- --env <env> --github` and sent by a coding agent with `gh secret set -f .secrets/github-db.<env>.env`. The Hyperdrive configuration is made with the **reader's direct** connection string (no `-pooler`), so the Worker can never connect as a role that bypasses row-level security.

**Bringing a company in.** `npm run tenant:add` (sign-in, Chapter 18), then `npm run tenant:load -- --env <env> --company <id> --folder <folder>`, then `npm run matrix:data -- --env <env>` before its first sign-in.

**Taking a company out.** `npm run tenant:export`, give the company its files, `npm run tenant:remove` (stops new tokens), then `npm run tenant:delete -- --company <id> --confirm <id>`. Keep the command's last line, "Every table now holds 0 rows for <id>", in the offboarding record.

**Rollback with a database.** `wrangler rollback` rolls back the Worker, never the database. Every migration adds, so the older connector still works against the newer tables. A migration that must remove something waits for a later pull request, after the code stopped using it (19.6). Neon keeps 6 hours of history on the free plan. A restore is a decision for a person, never an agent.

## The hosted worker (Chapter 23)

**Reference build, not yet run live.** This section was written with the files, before any run on the platform. Every id, date and number a run supplies is left as "not yet run": fill each one from your own run, and never guess one.

| What | Where it runs | Applied or deployed by |
| --- | --- | --- |
| The agent `ap-worker`, the environment `ap-sandbox`, the skill `invoice-triage`, the schedule `morning-triage` | The hosted platform, workspace `brightline-staging` | `npm run agent:apply -- --env staging` (plan first), and `.github/workflows/agents.yml` on a merge to `main` |
| The portal, `brightline-portal-staging` | Cloudflare Workers, with its own D1 database | `npx wrangler deploy --env staging` in `apps/portal/`, after `npm run migrate:portal:staging` |

**Changing the worker's rules.** Add `prompts/ap-worker.v<N+1>.md`, then `npm run agent:build`, which writes the body of `agents/ap-worker.md` from the newest version and `prompts/ap-worker.hosted.md`. Never edit the body by hand: `npm run check:agent-config` fails if the two differ. Open a pull request. Its checks need no key.

**Checks with no key.** `npm run agent:build -- --check`, `npm run check:agent-config`, `npm run test:hosted`, `npm run test:hosted:py`, `npm run test:portal`, `npm run typecheck:portal`.

**Secrets.** None is in a file git tracks.

| Secret | Where it lives | Who sets it |
| --- | --- | --- |
| The builder's staging key | `.secrets/anthropic.env`, 30-day expiry | You, in your own terminal (Task 0) |
| The portal's platform key | The portal Worker's secret `ANTHROPIC_API_KEY`, linked to the service account `brightline-portal`, 90-day expiry. Next expiry: not yet run | You, with `npx wrangler secret put` (F6) |
| The portal's client secret | `.secrets/portal.env` and the Worker's secret `PORTAL_CLIENT_SECRET`, and inside every vault credential's `refresh` block | Not yet built: see the end state's README |
| The webhook signing key | The Worker's secret `ANTHROPIC_WEBHOOK_SIGNING_KEY` | You, from the Console (Task 17) |
| CI | No key. Workload identity: the service account `brightline-ci` and one federation rule for `main` and `agents.yml` | You, in the Console (Task 13) |

**Rotating the portal's platform key.** Ten days before expiry, make a new key with the same settings, `npx wrangler secret put ANTHROPIC_API_KEY --env staging`, check that the portal starts a session, then delete the old key in the Console (F6).

**Stopping the morning job.** Pause the schedule in the Console, or archive the vault it uses: the portal pauses every schedule that uses a vault it archives (`apps/portal/src/vaults.ts`).

### The design table (23.18)

| Discipline | What was decided | Who decided it | The file or check that holds it |
| --- | --- | --- | --- |
| Context | One rules file, built from a versioned prompt plus five hosted-only lines. The triage skill attached by path. A session is one person and one company. The run date arrives in the first message, never from the model | The AP owner (the worker contract, Task 1) and the builder | `docs/worker-spec.md`, `prompts/`, `agents/ap-worker.md`, `skills/invoice-triage/`, `npm run agent:build -- --check` |
| Harness | Three file tools only. Connector tools ask by default, with four reviewed read tools allowed. One allowed host. A budget on every run: $0.50 a question, $1.00 a review, at most 10 cents for a test | The builder | `agents/ap-worker.md`, `environments/ap-sandbox.yaml`, `src/hosted/start-session.ts`, `npm run check:agent-config` |
| Graph | One agent, no subagents and no handoff. The portal starts every person's session with exactly one vault, theirs for that company | The builder | `src/hosted/start-session.ts`, `apps/portal/src/index.ts`, the session matrix (not yet built) |
| Loop | The morning triage: a schedule starts it, code checks the report against the session's own tool results, a failure goes back in plain words, and it stops after two corrections or at its budget | The AP owner (what "done" means) and the builder | `deployments/morning-triage.md`, `src/hosted/check-triage.ts` and its four fixtures, `apps/portal/src/morning.ts` |

## The extraction's gates (Chapter 25)

**Reference build, not yet run live.** No number here comes from a run.

Before the 7:10 session, the portal reads each new invoice with one Messages API exchange (`apps/portal/src/extraction.ts`). It is not a hosted session, because Managed Agents has no structured outputs.

| Part | Where |
| --- | --- |
| The rules | `prompts/extract-invoice.v3.md`, in the system prompt. A change is a new version file, a pull request and the whole suite |
| The task | The user turn: the invoice's name, and nothing else |
| The invoice's text | The result of the strict tool `get_invoice`, as one JSON string. Tool choice is `auto` |
| The shape | `schemas/invoice-extraction.schema.json`, sent in `output_config.format` with every range stripped (`src/extract/api-schema.ts`) |

Every answer passes three gates, in order, in `src/extract/gates.ts`. An answer that fails one is `needs_review`, with the gate and the reason, and waits for Ana Morales. It never reaches the due-date code.

| Gate | Stops | Sent again? |
| --- | --- | --- |
| `stop reason` | A decline, a cut answer, any stop the step never asks for, and an answer with no `get_invoice` call before it | A cut answer once, with a higher token limit. A decline never |
| `schema` | Text with no JSON value, and a shape the full schema refuses, ranges excluded | No |
| `values` | A range, a total that is not the subtotal plus tax, a vendor or a purchase order that is not in the tables, and terms of "other" | A wrong total, vendor or purchase order, at most twice. Never a range, and never "other" |

**The report's count by gate.** The portal's page shows, for the newest morning, how many answers passed all three gates and how many each gate stopped, with each stopped invoice's reason. Each invoice is in exactly one line: passed, or the first gate that stopped it. A decline is a normal response, so no error rate shows it. This count is the only place a week of declines would show.

**Migrations.** `apps/portal/migrations/0006_extraction_gates.sql` adds the gate to each extraction, and `known_records`, the vendor ids and purchase order numbers the value checks read. Nothing fills `known_records` yet: see the end state's README.

**Checks with no key.** `npm run test:output`, `npm run test:output:py`, `npm run test:port`, `npm run test:eval`, `npm run test:portal`, `npm run typecheck`, `npm run typecheck:portal`.

## The long session (Chapter 26)

The month-end review is one long session. These are the parts that keep its rule true to the last invoice.

- **The review's check.** `npm run check:review -- <trace>` runs `checkReview()` from `src/hosted/check-triage.ts` on a run's events. It is plain code. Run it after every change to the session. The portal's morning check still runs on the weekday triage only: wiring the review's check into the portal is not done.
- **The rule's home.** The sentence "every invoice that a review calls a problem carries its own policy line" is in the worker's instructions since `prompts/ap-worker.v3.md`. After a new version, run `npm run agent:build`, then `npm run check:agent-config`, then apply the agent as the hosted worker's section says.
- **The progress file.** `/memories/month-end-progress.md` is `data/memory/<company>/<person>/month-end-progress.md` on the computer that runs the loop. git ignores `data/memory/`. The folder's owner is set in `sessions/month-end.config.json`. The hosted worker has no memory tool: its platform keeps its files.
- **The cut at the tool.** `find_vendor` takes an optional `fields` in the practice connector only. The staging connector in `servers/ap-ts/` and its Python twin are not changed yet, so the hosted worker still gets every field.
- **The clearing.** `clearing` in `sessions/month-end.config.json`: the last 3 tool uses are kept, and the memory tool's results are left out. Your own copy of the conversation is never cut. Each clearing invalidates the cached part of the request.
- **The summary.** By threshold, with the instructions in `prompts/month-end-summary.v1.md`, which end by forbidding tool calls. Its cost is under `usage.iterations`, and the loop adds it to the run's total. A summary on demand goes in a request of its own (`src/loop/compaction.ts`).
- **The subagent.** `vendor-lookup` runs only on the SDK worker (`npm run month-end:sdk -- --subagent`). The worker loads no settings files, so the subagent's own prompt carries its rules.

## The review's two builds (Chapter 27)

Neither build is deployed. Both run on the builder's own computer, against the practice connector, with a turn limit and a $1.00 budget.

- **Before either runs for Dave.** Decide with whose access the workflow's own code calls the connector. Today it uses the builder's test token for the practice connector, as `npm run month-end` does. That question is open in the lab's page.
- **The budget.** The workflow's is `sessions/month-end.config.json`, held by `RunMeter` in your own loop's code. The orchestrator's is `maxBudgetUsd`, held by the SDK. A subagent spends from the same budget.
- **`needs_review`.** The workflow marks an invoice no branch covers, and it waits for Ana Morales. Nothing sends it to her yet: the review is a file, and the portal does not show it.
- **A new subagent.** Add its prompt as a file in `prompts/`, with the one tool its step needs and a turn limit of its own. The port reads the same file.
- **Checks with no key.** `npm run test:architecture`, `npm run test:port:py`, `npm run typecheck`, `npm run typecheck:sdk`.
