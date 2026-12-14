# Workflows for the lab release test

These two files belong in `.github/workflows/`. Claude can't write that folder from here, so copy them in by hand:

- `check-labs.yml` is new. On a pull request that touches Lab 38, 39 or 40, it runs `tools/check-labs.py`.
- `release-labs.yml` replaces the current one. It adds a `check-labs` job, and the `release` job now waits for it (`needs: check-labs`). If a starter's test counts change, or an answer key stops passing every test, no zip is published.

Run the same test on your own machine (Node 22 and npm), from the repository root:

```bash
python3 tools/check-labs.py
```

When a lab changes on purpose, change its expected counts at the top of `tools/check-labs.py` in the same commit.
