# The complete solution

To see every test pass, unzip this key outside the lab folder, then from the lab folder (with the key's `answer-key/` folder copied next to it, or the paths changed to where you unzipped it):

```bash
cp -r answer-key/solution/{src,tests,scripts,migrations,manifests,docs} .
cp answer-key/solution/{cloudflare.config.ts,package.json} .
mkdir -p answer-key/replaced && mv src/recorded.ts src/fixtures.ts scripts/lookup.mjs answer-key/replaced/
```

Then run `npm test`, `npm run compare` and `npm run arch`. The reference passes 132 tests: the 120 from Labs 33 to 39 and 12 new ones. The three files moved to `answer-key/replaced/` are the ones Task 3 moved into `src/runtime/pi/` and Task 1 found defined twice.

It is one way to build the bricks, not the only way. `src/runtime/pi/ap-worker.ts` is the conversation object from Labs 37 to 39, moved, with three changes: the tools' Zod schemas are converted for Pi, the approval signal is passed to the tools, and the prompt no longer holds a rule about money. The ambient code from Lab 38 and the model port from Lab 39 do not move: they import no runtime's package. The new migration is `0014_bricks.sql`, after Lab 39's `0013`.

`docs/bricks.md` and `docs/compare.md` here are one learner's answers, for comparison.
