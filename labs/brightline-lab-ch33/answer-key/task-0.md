# Task 0. Start clean

What you should see:
- `npm ls agents @earendil-works/pi-durable` shows `agents@0.35.0` and `@earendil-works/pi-durable@1.8.0`.
- `npm test` fails in every test file with an error that `src/worker.ts` cannot be found. That is the right reason: no worker exists yet.

If a test fails for another reason, such as a missing package or a TypeScript error, fix that first. A test that fails for the wrong reason tells you nothing later.

The billing check matters because Task 6 deploys. In the Cloudflare dashboard, look under Billing for the notification you set in 32.8.
