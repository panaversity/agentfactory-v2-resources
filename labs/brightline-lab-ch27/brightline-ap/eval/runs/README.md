# The suite's live runs, stored by commit

`npm run eval -- --live` stores the answers it gets in `eval/runs/<commit>/`, one run folder for the commit
they were made at, in the shape `tests/fixtures/eval/README.md` gives. Commit the folder with your pull
request: the suite's stored-run check in CI replays it, and Ana's mark in `data/golden/marks.csv` names
its commit. A commit that changes only her marks makes no new run.

No run is stored here yet.
