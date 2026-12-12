# The complete solution

To see every test pass, from the lab folder:

```bash
cp -r answer-key/solution/{src,tests,scripts,migrations,manifests,docs} .
cp answer-key/solution/{cloudflare.config.ts,package.json} .
mkdir -p answer-key/replaced && mv src/recorded.ts src/fixtures.ts scripts/lookup.mjs answer-key/replaced/
```

Then run `npm test`, `npm run compare` and `npm run arch`. The reference passes 115 tests. The three files moved to `answer-key/replaced/` are the ones Task 3 moved into `src/runtime/pi/` and Task 1 found defined twice.

It is one way to build the bricks, not the only way. `src/runtime/pi/ap-worker.ts` is Lab 37's conversation object, moved, with three changes: the tools' Zod schemas are converted for Pi, the approval signal is passed to the tools, and the prompt no longer holds a rule about money.

`docs/bricks.md` and `docs/compare.md` here are one learner's answers, for comparison.
