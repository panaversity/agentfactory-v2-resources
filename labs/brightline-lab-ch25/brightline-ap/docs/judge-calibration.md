# The judge's calibration

**Not yet measured.** This is the reference build's copy. No answer is recorded, Ana has marked none, and
the judge has read none. Every number below is blank on purpose, and nothing here is a result. Fill it from
your own run in Lab 24, Task 4.

| | |
| --- | --- |
| The judge's model | `src/eval/judge.config.json` names it. TODO(editor): the model is a proposal |
| The rubric | `prompts/judge-rubric.md`, at commit: TODO(run) |
| Which judge ran | TODO(run): the kit's recorded judge under the kit's first rubric (replay), or your judge under your rubric (a live step). Say which |
| Calibration answers | 30, from 15 questions |
| Held-out answers | 10, from 5 questions, with at least 3 of Ana's fails |

## The counts

Agreement with Ana on her 10 held-out answers, measured once:

- On her passes: TODO(run) of TODO(run)
- On her fails: TODO(run) of TODO(run)
- By the failure name each of her fails carries: TODO(run)

The report's line has this form: "agreed with Ana on 9 of her 10 held-out answers: 6 of 6 passes, 3 of 4
fails". That line is the form only. The real counts come from the run.

## Every held-out disagreement

TODO(run): one paragraph for each: the answer, Ana's mark, the judge's verdict, and why they differ.

## What the number shows

Forty cases teach the method and find failures.
Forty cases do not give production-level confidence.

## The held-out answers are used

The 10 held-out answers are now used. A later change to the rubric needs new held-out answers from Ana.
