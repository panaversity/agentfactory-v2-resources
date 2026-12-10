# Task 0. Set up, and set a spending limit

- `npm ls agents @earendil-works/pi-durable @openai/agents` shows `agents@0.35.0`, `@earendil-works/pi-durable@1.8.0` and `@openai/agents@0.22.x`.
- `npm test` fails in every test file because `src/pi-worker.ts` and `src/sdk-worker.ts` cannot be found. That is the right reason.
- In `package.json`, Pi Durable and `agents` are pinned to an exact version. Nothing says `latest`.

If the install crashes with "edgesOut", run `npm install --legacy-peer-deps`.
