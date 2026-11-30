# Task 1. Write the spec

**Where does the tenant come from?** A spec that works says it in one sentence: from the signed-in user's row in `users`, or from the assignment record that bound the conversation. Never from a request body, a URL, a tool argument or a model's output. If your spec does not say this, Claude Code will read the tenant from wherever is easiest, often the request body.

Also check that your spec has the five failure tests, each tenant's regions, and two contracts with different limits (Lahore Foods lower than Acme).

The reference is `solution/spec-platform.example.md`.
