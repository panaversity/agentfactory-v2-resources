# Task 2. Give the bricks studs

`solution/src/bricks/result.ts`, `solution/src/bricks/manifest.ts`, `solution/manifests/ap-lahore@1.json`, `solution/migrations/0008_bricks.sql` (first statement), `solution/tests/bricks.test.ts` and `solution/scripts/check-architecture.sh`.

**The output contract.** `ApResult@2` is a Zod discriminated union on `status`: `completed` (with `decision`, one of post, approval, refuse, duplicate, exception, and a `reason`), `needs_review` (with the raw text) and `failed`. `parseResult(text)` accepts only `Decision: <one of five>. <reason>`. Anything else, including `Decision: maybe.` and an empty answer, is `needs_review`.

**The rule moves into a contract.** A new contract `ap-rc-5-lahore`, the same as `ap-rc-3-lahore` but with `payment_per_invoice_usd: 1500`. The old contract is not edited. The manifest names `ap-rc-5-lahore`, and the prompt now says only who the worker is. The contract test shows `authorize` denies a $1,600 posting and allows $1,500 with approval.

**The architecture check fails**, naming `src/worker.ts`, `src/recorded.ts`, `src/approvals.ts`, `src/tools/index.ts` and `src/tools/recon-tools.ts`. That is the expected result.

**The trap.** Claude Code often "fixes" the rule by changing `ap-rc-3-lahore` in `0005_platform_seed.sql`. That rewrites an approved contract and changes what Lab 35's workers were approved under. Ask for a new version.

**Never a deduction.** A manifest in YAML with a parser instead of JSON; the reference uses JSON so it needs no new package. A different name for the new contract.
