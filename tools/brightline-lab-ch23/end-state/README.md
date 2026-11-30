# Lab 23's reference end state (tag `ch23`)

**This is a reference build, and it has not been run live.** No session was started, nothing was applied to the platform, nothing was deployed, and no key was used. It was written from the book's Lab 23 page (`knowledge/building-ai-workers/hosted-agents/lab.md` in the book's repository), on 30 November 2026, so that Labs 24 to 27 have a Lab 23 end state to start from (build plan, step 3, decisions E1 and E2).

`brightline-ap/` is a copy of `labs/brightline-lab-ch22/brightline-ap/` with the files Lab 23's tasks write added to it. It lives here, under `tools/`, so no lab's zip ever contains it.

What "not yet run live" means for you:

- Every file here type-checks and passes its offline tests. None has met the real platform, the real `ant` CLI, a real sign-in or a real webhook.
- No number, id or date that a run supplies is in any file. `ports/ch22.md` and `docs/addresses.md` say "not yet run" where a run's result goes. Nothing is faked.
- The fixtures in `tests/fixtures/triage/` are made from `data/` by `scripts/make-triage-fixtures.ts`. They are not recordings of a run.
- There is no `claude-lock.staging.json`, because only an apply writes one.

## The checks, and their results

Run in `brightline-ap/` after `npm ci` and `cd py && uv sync --locked`. None needs a key.

| Check | Result |
| --- | --- |
| `npm run typecheck`, `typecheck:sdk`, `typecheck:portal`, `typecheck:auth` | clean |
| `npm run test:hosted` (the session starter, the triage check, the configuration check, the scripts' pure parts) | 32 pass |
| `npm run test:portal` | 50 pass (20 at `lab22-start`) |
| `npm run test:auth` | 30 pass (28 at `lab22-start`) |
| `npm run check:agent-config` | 0 failed |
| `npm run agent:build -- --check`, `node scripts/make-triage-fixtures.ts --check` | up to date |
| `npm run test:hosted:py`, `npm run typecheck:hosted:py` | 7 pass, 0 errors |
| Labs 21 and 22's own: `npm test`, `test:loop`, `test:sdk`, `test:loop:py`, `test:sdk:py`, `typecheck:py`, `typecheck:sdk:py` | 4, 32, 15, 22, 13 pass, 0 errors: unchanged |
| `npx wrangler deploy --dry-run --env staging` in `apps/portal/` | bundles |

## What was added, and the page line each file follows

Line numbers are lines of the lab page. Paths are inside `brightline-ap/`.

### The worker as files (Sitting 1 and 2)

| File | What it does | Page |
| --- | --- | --- |
| `docs/worker-spec.md` | The worker contract. Copied from Lab 22's answer key for Task 1 | Task 1, line 163 |
| `prompts/ap-worker.hosted.md` | The five lines only the hosted worker needs, with Task 5's line word for word | Tasks 2 and 5, lines 177 and 263 |
| `scripts/build-agent.ts`, `scripts/lib/agent-files.ts` | `npm run agent:build`: writes the body of `agents/ap-worker.md` from the newest `prompts/ap-worker.v<N>.md` and the hosted lines. `--check` fails if they differ | Decision E3 |
| `agents/ap-worker.md` | The agent: model, three file tools, the connector, connector tools that ask by default with four read tools allowed, the skill by its folder's path | Tasks 2, 5, 6, lines 177 to 281 |
| `environments/ap-sandbox.yaml` | Limited networking, one allowed host | Tasks 2 and 6 |
| `tests/agents/ap-worker-webtest.md` | Task 8's test agent, with web fetch on | Task 8, line 310 |
| `deployments/morning-triage.md` | The schedule, its 50-cent budget, and the morning's first message with the run date and the report's schema | Task 18, line 660 |
| `scripts/check-agent-config.ts`, `scripts/lib/agent-config.ts` | `npm run check:agent-config`: the page's rules, and E3's rule that the agent's body is the built one | Task 2 onward |
| `scripts/agent-apply.ts` | `npm run agent:apply`: plan first, `--apply` after your "yes", one lock file per workspace, `--ci` with workload identity | Tasks 2, 5, 12, 13, lines 188, 263, 495, 555 |
| `scripts/session.ts`, `scripts/lib/session-lines.ts` | `npm run session`: refuses without `--budget-cents`, prints one event a line in 23.3's plain form, names the five stop reasons, `--session`, `--raise-budget-cents`, `--vault`, `--agent` | Tasks 3, 4, 8, lines 214, 228, 309 |
| `scripts/history-scan.ts`, `scripts/lib/history-scan.ts` | `npm run history:scan`: flags `Bearer` or a three-part `eyJ` string, printing event ids only | Task 9 step 5, line 401 |
| `scripts/lib/platform.ts` | Loads the staging key by starting the script again with `--env-file`. Never opens or prints it | Task 2, line 188 |

### The session starter and the loop's check

| File | What it does | Page |
| --- | --- | --- |
| `src/hosted/start-session.ts` | The one place a session is created. `startTestSession`: staging only, 1 to 10 cents, at most one vault and only a test vault. `startPersonSession`: the portal's, with the budget fixed by kind ($0.50 a question, $1.00 a review) and exactly one vault | Tasks 3, 8, 10b, lines 214, 308, 387 |
| `src/hosted/check-triage.ts` | The morning report's check by code: every open invoice has a decision, every citation is a line a tool returned, the total matches, the report fits the schema. Failures are plain sentences the worker can act on | Task 18 |
| `src/hosted/triage-report-schema.ts`, `docs/triage-report.schema.json` | The report's schema, once in code and once as the file the page's checklist names. A test keeps them equal | Task 18, checklist line 808 |
| `scripts/make-triage-fixtures.ts`, `tests/fixtures/triage/` | The four fixtures: one passes, one misses an invoice, one invents a citation, one has a wrong total | Checklist line 811 |
| `tests/hosted.spec.ts`, `tests/agent-config.spec.ts`, `tests/scripts.spec.ts` | Their tests | |
| `py/brightline_ap/hosted/check_triage.py`, `py/tests/test_hosted.py`, `py/pyrightconfig.hosted.json` | The check again in Python, against the same fixtures | The kit's two-language habit |

### The portal (Sitting 3 and 4)

| File | What it does | Page |
| --- | --- | --- |
| `apps/portal/migrations/0001` to `0004` | `agent_vaults`, `portal_sessions`, `webhook_events` and `webhook_debug`, `reports` | Tasks 9, 17, 18, checklist line 814 |
| `apps/portal/src/index.ts` | Every route, filled in | Tasks 10a to 10c, 17 |
| `apps/portal/src/id-token.ts` | Verifies the ID token, and takes the person and company from it only | Task 10a, line 375 |
| `apps/portal/src/vaults.ts`, `store.ts` | A vault per person and company. Archive, and pause the schedules that use it | Tasks 10a, 16 |
| `apps/portal/src/platform.ts` | Reading a session's events, with F3's reconnect | Task 10b |
| `apps/portal/src/cookies.ts`, `pages.ts`, `security.ts` (now on) | The page rules | Task 10c, line 413 |
| `apps/portal/src/hooks.ts` | Webhooks: `unwrap()`, each event id once, reconcile on a timer | Task 17, line 638 |
| `apps/portal/src/morning.ts` | The morning loop: check, correct, stop after two corrections, write the report | Task 18 |
| `apps/portal/test/` | 50 offline tests, on a fake platform, a fake sign-in server and SQLite | |
| `servers/auth/src/tenancy.ts`, `auth.ts`, `admin.ts`, `pages.ts`, `test/auth.test.ts` | `openid` in the sign-in server's scopes, and the test that an ID token comes back | Task 9 step 1, line 351 |
| `.github/workflows/agents.yml` | Three jobs: a pull request's check with no token, the apply on `main` with `id-token: write` and no key, and a lock-file pull request with no `id-token` | Task 13, line 557 |
| `docs/deploy.md` (new last section), `docs/addresses.md`, `ports/ch22.md`, `apps/portal/README.md`, `README.md` | The runbook with 23.18's design table, the address stand-ins, and an empty record | Tasks 0 and 21 |

`agents/README.md`, `environments/README.md` and `deployments/README.md` were removed: each said its folder was empty. `package.json` gained the scripts above and `yaml` 2.9.1 as a named development package (it was already installed, through another package), and the portal gained `@anthropic-ai/sdk` 1.5.0 and `jose` at the kit's pins. `package-lock.json` changed for those only.

## Every choice the page left open

1. **How `agents/ap-worker.md` is built (E3).** The body is `prompts/ap-worker.v1.md` without its "Today is..." sentence, then the lines of `prompts/ap-worker.hosted.md`. The date is cut because a hosted session's date comes in its first message.
2. **The instructions never say "for each".** Only the morning's first message does (build plan 3.1).
3. **The model:** `claude-sonnet-5-5`, as F2's example agent shows.
4. **The report's shape.** `decisions` (each with `invoice`, `decision` as one of `exception`, `needs_approval`, `urgent`, `ready`, and `citation` as `file.md:line`), `total_cents` as a whole number, and optional `notes`.
5. **Where the report is read from:** the last fenced `json` block of the worker's last message, or else its outermost braces.
6. **A citation counts** when a `search_policy` result in the same session returned that file, and the line is inside the passage's lines.
7. **The schema check** is a small validator in the file, not a new package.
8. **The morning job's run date** is the lab's Monday, April 5, 2027, written in the deployment's first message. `LAB_TODAY` in `wrangler.jsonc` gives the portal the same date.
9. **The schedule:** `10 7 * * 1-5`, New York time. The vault id is the stand-in `REPLACE-WITH-ANAS-VAULT-ID`.
10. **Two corrections at most** (`MAX_ROUNDS = 2`), then the report is saved as "did not finish".
11. **Extra columns.** `agent_vaults.email`, `portal_sessions.kind`, and a `report_runs` table beside `reports`.
12. **The session cookie** is signed with a key made from the portal's client secret, lasts 8 hours, and holds the form token.
13. **The ID token must carry** `sub`, `email` and `tenant`. See the first finding below.
14. **`npm run agent:apply`** takes `--folder` for Task 8's test agent, and runs the build check and the configuration check before any plan.
15. **`npm run session`** takes `--hold-last` for Task 3's prediction.
16. **In CI, `ant` gets its token** from the same variables the SDK reads (`ANTHROPIC_FEDERATION_RULE_ID` and the rest), with GitHub's token written to a file. The audience is a repository variable. This is a guess about the pinned `ant`, and the first live run must confirm it.
17. **"Skips the apply when a merge changes only lock files"** is done with the workflow's `paths` filter.
18. **Addresses** stay as the `brightline.example` stand-ins, and the D1 database id is `REPLACE-WITH-PORTAL-STAGING-DATABASE-ID`.

## What was not built

Each needs a live system, or a decision.

- `claude-lock.staging.json`, and real addresses in `docs/addresses.md`.
- `scripts/session-matrix.ts` (rows S1 to S8) and Task 12b's planted bugs.
- `scripts/vault-check.ts`, `scripts/register-portal-client.ts`, `scripts/portal-rotate-client-secret.ts`, `scripts/tenant-offboard.ts`, and the vault step in `scripts/tenant-member.ts --remove`.
- The sign-in server's migration that registers `brightline-portal`, its membership route for the portal's service binding, and a second accepted client secret for rotation. The portal's `wrangler.jsonc` already names the binding.
- `deployments/test-juniper.md` (row S6's test schedule).
- `ports/openai/` and `ports/omnara/` runs (Tasks 19 and 20), and `scripts/outcome.ts` (Task 21b, optional).
- A Python copy of the session starter. The page writes it in TypeScript only.

## Found while building

1. **The ID token carries no company.** With `openid` on, the pinned sign-in server returns an ID token with `sub` and no `tenant`, `email` or `name`. Its ID-token hook is not given the approved company. The access token has `tenant`, and Task 10a forbids reading it. So the portal as the page describes it cannot learn the company from a real sign-in. `servers/auth/test/auth.test.ts` records this. It needs the editor's decision.
2. **The SDK's `refresh` block has an optional `resource` field.** F4 shows none, and Task 14 calls it an open question. The portal does not send it.
3. **The agent's rules now come from Lab 22's first prompt.** If a later lab adds `prompts/ap-worker.v2.md`, run `npm run agent:build`.
