# The complete solution

To see every test pass: `cp -r answer-key/solution/{src,tests,cloudflare.config.ts} .` then `npm test`.
The solution keeps the Task 3 worker (`SdkWorker`) and the Task 4 worker (`DurableSdkWorker`) side by side,
so `tests/sdk.test.ts` shows test (a) failing before and passing after. In your own lab, Task 4 changes `src/sdk-worker.ts` in place.
