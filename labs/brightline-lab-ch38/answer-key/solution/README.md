# The complete solution

To see every test pass, unzip this key outside the lab folder, then from the lab folder (with the key's `answer-key/` folder copied next to it, or the paths changed to where you unzipped it): `cp -r answer-key/solution/{src,migrations} .` then `npm test`.
It is one way to pass the kit, not the only way. It adds `migrations/0009_ambient.sql` and `0010_ambient_seed.sql` (registered in `src/migrations.ts`), the files in `src/ambient/`, the fix to the log line in `src/ambient/model.ts` (Task 6) and the Lahore Foods role prompt in `src/worker.ts` (Task 1).
