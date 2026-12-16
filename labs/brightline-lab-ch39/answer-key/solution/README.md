# The complete solution

To see every test pass, unzip this key outside the lab folder, then from the lab folder (with the key's `answer-key/` folder copied next to it, or the paths changed to where you unzipped it): copy `answer-key/solution/src` and `migrations` over the lab folder, copy `docs/benchmarks.example.md` to `docs/benchmarks.md`, delete `src/health.ts`, then `npm test`.
It is one way to pass the kit, not the only way. It adds `src/models/` (the port and the league) and `migrations/0012_models.sql` and `0013_models_seed.sql`, and changes `src/ambient/model.ts`, `day.ts` and `revision.ts`.
