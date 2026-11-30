# Task 2. Memory and experience

**What good looks like:** 300 experience records after `load-month`, and none more after loading again. A real assignment writes its record once, however often its end is read (the record is keyed by the assignment ID). A search for "Acme Supplies" returns only Acme's verified, unexpired memories: not an expired one, not a proposed one, not Lahore Foods' one, however similar.

**Where the permission check sits:** in the query, before ranking. The reference filters by tenant, status and validity in SQL, then by scope and release, and only then ranks by similarity. On Neon you put the ranking in the same query (`order by embedding <=> $n`); the local stand-in ranks in code.

**The model switch:** retrieval runs before any model, so the same memories come back on both models. The answers may still differ; in the recording, the economy model used the partial-delivery memory and still answered V4 wrongly. That difference is what you measure.

Reference: `solution/src/memory.ts`, `solution/migrations/0006_learning.sql`, `solution/tests/memory.test.ts`.
