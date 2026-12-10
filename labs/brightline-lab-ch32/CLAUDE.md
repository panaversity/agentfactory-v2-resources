# Versions (do not change without a task that says so)
- agents 0.35.x and @earendil-works/pi-durable 1.8.x, @earendil-works/pi-ai 1.8.x.
  Pi Durable is experimental: read node_modules/agents/docs/harnesses/pi.md and
  node_modules/@earendil-works/pi-durable/README.md before you use an API.
  Never guess a Pi API from memory.
- @openai/agents 0.22.x for the comparison worker.

# Rules
- One Durable Object per conversation. Create the Pi registry per object, never at module scope.
- A tool with side effects is replay-safe only if it saves its idempotency key with api.memo()
  before the outside call.
- Tests run with recorded model answers. Never put an API key in a test.
- Do not mark a task done until npm test passes.

@AGENTS.md
