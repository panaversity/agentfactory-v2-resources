# Your addresses (Lab 23, Task 0, step 6)

**Not yet filled in.** This is the reference build, which has not been run live, so it has no real addresses. Task 0 replaces each stand-in below with your own staging address, on your workers.dev subdomain or your own domain. When the lab is done, no address here ends in `brightline.example`.

| What | Stand-in used in the files | Your real staging address |
| --- | --- | --- |
| The connector, with `/mcp` | `https://ap-staging.brightline.example/mcp` | not yet run |
| The sign-in server | `https://auth-staging.brightline.example` | not yet run |
| The portal, `brightline-portal-staging` (Task 10a) | `https://portal-staging.brightline.example` | not yet run |
| The matrix's copy, `brightline-portal-matrix` (Task 12b) | `https://portal-matrix-staging.brightline.example` | not yet run |

The connector's address is in three places, and `npm run check:agent-config` fails if they differ: `agents/ap-worker.md` (the connector), `environments/ap-sandbox.yaml` (the allowed host), and each vault credential (made by the portal from its `AP_URL`).
