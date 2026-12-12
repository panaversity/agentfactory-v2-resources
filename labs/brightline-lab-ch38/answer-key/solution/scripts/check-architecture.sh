#!/usr/bin/env bash
# Lab 38, Task 2: only src/runtime/ may import a runtime's packages. Exits 1 and names each file that crosses the line.
set -euo pipefail
cd "$(dirname "$0")/.."
pattern='from "(@earendil-works/|agents/|@openai/agents)'
bad=$(grep -rlE "$pattern" src scripts tests --include='*.ts' --include='*.mjs' | grep -v '^src/runtime/' || true)
if [ -n "$bad" ]; then
  echo "A runtime package is imported outside src/runtime/:"
  echo "$bad" | sed 's/^/  /'
  exit 1
fi
echo "ok: runtime packages are imported only in src/runtime/"
