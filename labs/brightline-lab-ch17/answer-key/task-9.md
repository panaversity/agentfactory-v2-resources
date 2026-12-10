# Lab 17 answer key: Task 9. Generate the Python server

The answers for Task 9 of Lab 17, in Chapter 17 of *The AI Agent Factory*, Second Edition. Every name, number and company in this lab is invented.

**How this key is used.** Open this file in a text editor, never in the coding agent. An agent that can read the answers is not tested by them.

`npm run test:py` and `npm run check:py` pass. Compare with [`py/brightline_ap/connector.py`](https://github.com/panaversity/agentfactory-v2-resources/tree/main/labs/brightline-lab-ch17/answer-key/files/py/brightline_ap/connector.py) and [`py/brightline_ap/mcp_server.py`](https://github.com/panaversity/agentfactory-v2-resources/tree/main/labs/brightline-lab-ch17/answer-key/files/py/brightline_ap/mcp_server.py). The tools have the same names, titles, descriptions, annotations and error wording as the contract, and each page handle is sealed with AES-256-GCM.

The Worker: compare [`servers/ap-py/pyproject.toml`](https://github.com/panaversity/agentfactory-v2-resources/tree/main/labs/brightline-lab-ch17/answer-key/files/servers/ap-py/pyproject.toml), which lists only what the entry imports, [`servers/ap-py/src/entry.py`](https://github.com/panaversity/agentfactory-v2-resources/tree/main/labs/brightline-lab-ch17/answer-key/files/servers/ap-py/src/entry.py) and [`scripts/prepare-py-worker.ts`](https://github.com/panaversity/agentfactory-v2-resources/tree/main/labs/brightline-lab-ch17/answer-key/files/scripts/prepare-py-worker.ts). `npm run dev:py-worker` starts it at `http://127.0.0.1:8718/mcp`. If `pywrangler` stops because a package has no Pyodide build, check that the Worker's `pyproject.toml` does not list `brightline-ap` itself: `py/`'s pinned versions are for your computer.
