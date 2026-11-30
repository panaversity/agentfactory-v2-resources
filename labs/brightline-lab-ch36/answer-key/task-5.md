# Task 5. From reasoning to code

**Is it worth building?** The proposal shows 180 invoices in one layout with no corrections, and names two exceptions (credit notes, and the 2025 template). It saves one extract call per invoice, about $0.0012. That is about $0.22 a month for this worker: small. Build it if you value the quality (a tool does not misread the footer on a busy day) and will maintain it. Both answers are defensible if you give the reason.

**What good looks like:** `extract_acme_footer_po` reads the PO from all 180 evidence invoices, says `not this layout` for the credit note, the 2025 template and other suppliers, and calls no model. It goes through the states as a tool candidate (written by a person, not by dreaming), and the release manifest lists `"tools": { "acme-footer-po": 1 }`.

**Feed it a different layout:** it says `not this layout`, and the replay charges the extract call as before: the worker reasons about it.

**A note on scope.** In the lab, the release's tools are applied in the replayed month. The conversation's own tool list is not yet built from the release manifest. Wiring that is a good extension.

Reference: `solution/src/tools/extract-acme-footer-po.ts`, `solution/tests/tool.test.ts`.
