#!/usr/bin/env bash
# The worker's architecture checks. Exits 1 and names each file that crosses a line.
#   Lab 40, Task 2: only src/runtime/ may import a runtime's packages.
#   Lab 42, Task 5: only src/devices/adapter/ may name the hardware standard (42.5). Its name is spelled with
#   character classes below, so this file never names it either.
set -euo pipefail
cd "$(dirname "$0")/.."
fail=0
# Static imports with either quote, re-exports, dynamic import() and require(): any of them can bring a runtime in.
pattern='(from|import|import\(|require\()[[:space:]]*["'"'"'](@earendil-works/|agents(/|["'"'"'])|@openai/agents)'
bad=$(grep -rlE "$pattern" src scripts tests --include='*.ts' --include='*.mts' --include='*.mjs' --include='*.js' | grep -v '^src/runtime/' || true)
if [ -n "$bad" ]; then
  echo "A runtime package is imported outside src/runtime/:"
  echo "$bad" | sed 's/^/  /'
  fail=1
else
  echo "ok: runtime packages are imported only in src/runtime/"
fi
# Any code, config or data file in the worker, the twin, the device or the machines' folders; prose (.md) is not code.
standard='[M]odel[^[:alnum:]]{0,3}[H]ardware[^[:alnum:]]{0,3}[S]tandard|(^|[^[:alnum:]_])[M][H][S]([^[:alnum:]_]|$)'
named=$(grep -rIilE "$standard" src scripts tests twin device machines \
  --exclude-dir=node_modules --exclude-dir=target --exclude='*.md' 2>/dev/null | grep -v '^src/devices/adapter/' || true)
if [ -n "$named" ]; then
  echo "The hardware standard is named outside src/devices/adapter/ (only the adapter may know it):"
  echo "$named" | sed 's/^/  /'
  fail=1
else
  echo "ok: only src/devices/adapter/ names the hardware standard"
fi
exit $fail
