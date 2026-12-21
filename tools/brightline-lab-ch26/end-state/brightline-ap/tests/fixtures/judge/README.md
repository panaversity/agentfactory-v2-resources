# The judge's recorded replies

`bad-replies/` holds three replies written by hand for the parser's tests. They need no run.

TODO(run): `calibration/` is not recorded yet. When it is, it holds the judge's reply to each of the 30
calibration answers, under the kit's own first rubric, which is saved beside them as `rubric.first.md`, with
a `manifest.json` that names the judge's model and the day.

**A limit to know.** You write your own rubric in Task 3, and you revise it in Task 4. The kit cannot hold a
judge's replies under a rubric it has never seen. So with no key, Tasks 3 and 4 replay the judge under the
kit's first rubric, and their tables show that judge, not yours. Your own rubric is tried only by a live
step. Say which one you ran in `docs/judge-calibration.md`.
