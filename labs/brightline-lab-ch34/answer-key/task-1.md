# Task 1. Write the spec

A spec that works lists, for each of the ten steps, its retry rule and whether it changes something outside. Four things change something outside, and each needs its key:

| What | Key |
| --- | --- |
| Starting the Workflow | the process ID, `recon-<client>-<month>` |
| The outbox row and the process event | the event ID, `recon-acme-2026-11:started` |
| Publishing the report (step 9) | `recon-acme-2026-11:publish` |
| Telling the worker (step 10) | the operation ID `recon-acme-2026-11:result` |

The review link is used once (its token ID), and a web event is accepted once (its event ID). The reference is `solution/spec-reconcile.example.md`.
