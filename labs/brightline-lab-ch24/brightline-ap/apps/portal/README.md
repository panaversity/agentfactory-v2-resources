# The AP portal (Lab 23)

Brightline's AP portal: a Cloudflare Worker, `brightline-portal`, where a person signs in and asks the AP worker a question. This is the reference build of the finished portal, written from the lab page and **not yet run live**. Its tests use a fake platform, a fake sign-in server and a database in memory.

| File | What it holds | Task |
| --- | --- | --- |
| `src/index.ts` | The routes: sign-in, the callback, the question form, a session's events, confirmations, sign-out, the webhook endpoint, and the hourly reconcile | 10a to 10c, 17, 18 |
| `src/sign-in.ts` | Chapter 18's sign-in, from the portal's side: PKCE, `state`, and swapping the code for tokens | 10a |
| `src/id-token.ts` | Verifies the ID token, and takes the person and company from it | 10a |
| `src/cookies.ts`, `src/security.ts` | The signed session cookie, form tokens, the content security policy. On | 10c |
| `src/vaults.ts`, `src/store.ts` | One vault per person and company, in `agent_vaults`. Archiving, and pausing the schedules that use a vault | 9, 10a, 16 |
| `src/platform.ts` | The platform client, and reading a session's events with reconnect | 10b |
| `src/pages.ts` | The pages. Everything from a tool or the worker is shown as text | 10c |
| `src/hooks.ts` | Webhooks: signature check, each event handled once, then fetch and act | 17 |
| `src/morning.ts` | The morning job: check the report, send a correction, stop after two, write the report row | 18 |
| `migrations/` | `agent_vaults`, `portal_sessions`, `webhook_events` and `webhook_debug`, `reports` | 9, 17, 18 |
| `test/` | `npm run test:portal`, offline | each task |

Secrets never go in these files. You set each one yourself, in your own terminal, with `npx wrangler secret put <NAME> --env staging` in this folder, pasting its value at the prompt. The agents' settings forbid them that command.
