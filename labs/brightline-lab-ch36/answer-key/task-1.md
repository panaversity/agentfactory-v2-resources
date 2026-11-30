# Task 1. Write the spec

**Which test would catch dreaming writing straight to memory?** Two, and you need both:

1. A role test: `db(env, "dreaming")` tries to insert into `memories` and gets `permission denied for table memories`. This catches the database role being too wide.
2. A state test: after a dreaming run, `memories` has no new rows and every candidate is `proposed` (or moved on by the runner, never by dreaming). This catches code that writes memory through the worker's own role.

A spec that works also lists the memory tables and what each memory records (source, approver, validity, status, history), dreaming's seven steps and four rules, the four evaluation rules, the nine states and who moves each, the learning budget and stop rules, and the autonomy report's measures.

The reference is `solution/spec-learning.example.md`.
