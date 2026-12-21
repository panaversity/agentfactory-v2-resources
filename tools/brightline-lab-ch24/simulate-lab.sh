#!/usr/bin/env bash
# Lab 24, offline: a reader's Task 1, step 1, on the built zip, then every check that needs no network and no key.
#
#   bash simulate-lab.sh <brightline-lab-ch24.zip> <work folder>
#
# It unzips the zip as a reader would, checks it holds no answer key, puts brightline-ap/ under git and tags
# lab24-start, installs, runs every type check and offline test, and runs verify-tags.sh. Nothing here signs in,
# deploys or calls a model. No run is recorded yet, so no check here replays one.
set -u
ZIP=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
WORK=$2
HERE=$(cd "$(dirname "$0")" && pwd)
FAILS=0
row() { printf '%-52s %-22s %s\n' "$1" "$2" "$3"; [ "$3" = PASS ] || FAILS=$((FAILS + 1)); }
count_vitest() { sed -n 's/.*Tests  *\([0-9][0-9]*\) passed.*/\1/p' "$1" | tail -1; }
count_pytest() { sed -n 's/^\([0-9][0-9]*\) passed.*/\1/p' "$1" | tail -1; }
count_node() { sed -n 's/^[ℹ#] pass \([0-9][0-9]*\)$/\1/p' "$1" | tail -1; }
LOG="$WORK/logs"

rm -rf "$WORK"; mkdir -p "$WORK" "$LOG"
(cd "$WORK" && unzip -q "$ZIP") || { echo "cannot unzip $ZIP"; exit 1; }
cd "$WORK/brightline-lab-ch24" || exit 1
[ ! -e answer-key ] && row "the zip holds no answer key" "none" PASS || row "the zip holds no answer key" "none" FAIL
[ -z "$(find . -name node_modules -o -name .venv -o -name .wrangler | head -1)" ] && row "no node_modules, .venv or .wrangler" "none" PASS || row "no node_modules, .venv or .wrangler" "none" FAIL
[ -f LAB.md ] && [ -f README.md ] && row "LAB.md and README.md" "both" PASS || row "LAB.md and README.md" "both" FAIL
cd brightline-ap || exit 1

export GIT_AUTHOR_NAME="Lab reader" GIT_AUTHOR_EMAIL="reader@example.invalid"
export GIT_COMMITTER_NAME="Lab reader" GIT_COMMITTER_EMAIL="reader@example.invalid"
git init -q -b main && git add -A && git commit -q -m "Start of Lab 24" && git tag lab24-start
[ "$(git rev-parse lab24-start)" = "$(git rev-parse HEAD)" ] && row "Task 1: first commit, tag lab24-start" "one commit" PASS || row "Task 1: first commit, tag lab24-start" "one commit" FAIL

npm ci --no-audit --no-fund > "$LOG/npm-ci.txt" 2>&1 && row "npm ci" "installs" PASS || row "npm ci" "installs" FAIL
(cd py && uv sync --locked > "$LOG/uv-sync.txt" 2>&1) && row "cd py && uv sync --locked" "installs" PASS || row "cd py && uv sync --locked" "installs" FAIL
(cd py && uv run --locked python -m compileall -q brightline_ap > /dev/null 2>&1)

for s in typecheck typecheck:sdk typecheck:portal check:py typecheck:py typecheck:sdk:py typecheck:hosted:py typecheck:eval:py check:agent-config; do
  npm run -s "$s" > "$LOG/${s//:/-}.txt" 2>&1 && row "npm run $s" "clean" PASS || row "npm run $s" "clean" FAIL
done
npm run -s agent:build -- --check > "$LOG/agent-build.txt" 2>&1 && grep -q "ap-worker.v2.md" "$LOG/agent-build.txt" && row "npm run agent:build -- --check" "built from v2" PASS || row "npm run agent:build -- --check" "built from v2" FAIL

check() { # name, expected, counter
  npm run -s "$1" > "$LOG/${1//:/-}.txt" 2>&1; local ok=$?; local n; n=$($3 "$LOG/${1//:/-}.txt")
  [ $ok -eq 0 ] && [ "${n:-0}" = "$2" ] && row "npm run $1" "$2 passed" PASS || row "npm run $1" "$2 passed (got ${n:-none})" FAIL
}
check test:hosted 32 count_vitest
check test:portal 50 count_vitest
check test:loop 32 count_vitest
check test:sdk 15 count_vitest
check test 4 count_node
check test:auth 30 count_node
check test:hosted:py 7 count_pytest
check test:loop:py 22 count_pytest
check test:sdk:py 13 count_pytest
# The kit holds no suite test yet: Task 1 writes the first. Both commands must still end cleanly.
npm run -s test:eval > "$LOG/test-eval.txt" 2>&1 && row "npm run test:eval" "no tests yet" PASS || row "npm run test:eval" "no tests yet" FAIL

grep -q "keep its conditions" prompts/ap-worker.v2.md && grep -q "keep its conditions" agents/ap-worker.md && row "the line Task 5 cuts" "prompt and agent file" PASS || row "the line Task 5 cuts" "prompt and agent file" FAIL
[ "$(ls data/golden/invoices | wc -l | tr -d ' ')" = 15 ] && row "data/golden/invoices" "15" PASS || row "data/golden/invoices" "15" FAIL
[ "$(wc -l < data/golden/marks.csv | tr -d ' ')" = 1 ] && row "data/golden/marks.csv" "header only" PASS || row "data/golden/marks.csv" "header only" FAIL
[ ! -e prompts/judge-rubric.md ] && [ ! -e src/eval ] && [ ! -e data/golden/split.yaml ] && row "nothing a reader makes is in the kit" "none" PASS || row "nothing a reader makes is in the kit" "none" FAIL
n=$(ls docs/chapter-24 | grep -cE '^(24\.([1-9]|10)|overview|README)\.md$'); [ "$n" = 12 ] && row "docs/chapter-24" "12 files" PASS || row "docs/chapter-24" "12 files (got $n)" FAIL
[ -z "$(git status --porcelain)" ] && row "the checks changed no tracked file" "clean" PASS || row "the checks changed no tracked file" "clean" FAIL

bash "$HERE/verify-tags.sh" "$PWD" > "$LOG/verify-tags.txt" 2>&1 && row "verify-tags.sh" "Lab 23 + Lab 24" PASS || row "verify-tags.sh" "Lab 23 + Lab 24" FAIL
sed 's/^/    /' "$LOG/verify-tags.txt"

echo
[ $FAILS -eq 0 ] && echo "simulate-lab: every offline check passed" || echo "simulate-lab: $FAILS check(s) failed; logs in $LOG"
[ $FAILS -eq 0 ]
