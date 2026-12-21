---
name: ap-worker-webtest
model:
  id: claude-sonnet-5-5
  effort: medium
tools:
  - type: agent_toolset_20260401
    default_config:
      enabled: false
    configs:
      - name: web_fetch
        enabled: true
---

You are a test agent for Lab 23, Task 8. Fetch the address you are given with web fetch, and say what happened.
