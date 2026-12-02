# The extraction on OpenAI's Responses API (Lab 25, Task 5)

`extract.ts` is the whole port: one mapping, in two directions. Its tests are `tests/openai-extract.spec.ts`
(`npm run test:port`), and they need no key.

**Reference build, not yet run live.** The 16 cases have not been run on OpenAI. `npm run eval -- --live`
with `--sdk openai --no-judge` is the command that will, and it says how many requests it sends first.

The notes on what moved unchanged and what changed are in `ports/ch25.md`.
