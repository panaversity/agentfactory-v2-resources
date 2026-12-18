#!/usr/bin/env bash
# Lab 40, Task 2: only src/runtime/ may import a runtime's packages. Exits 1 and names each file that crosses the line.
set -euo pipefail
cd "$(dirname "$0")/.."
# Static imports with either quote, re-exports, dynamic import() and require(): any of them can bring a runtime in.
pattern='(from|import|import\(|require\()[[:space:]]*["'"'"'](@earendil-works/|agents(/|["'"'"'])|@openai/agents)'
bad=$(grep -rlE "$pattern" src scripts tests --include='*.ts' --include='*.mts' --include='*.mjs' --include='*.js' | grep -v '^src/runtime/' || true)
if [ -n "$bad" ]; then
  echo "A runtime package is imported outside src/runtime/:"
  echo "$bad" | sed 's/^/  /'
  exit 1
fi
echo "ok: runtime packages are imported only in src/runtime/"
