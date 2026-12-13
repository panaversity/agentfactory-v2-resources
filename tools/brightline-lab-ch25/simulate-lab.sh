#!/usr/bin/env bash
# Lab 25, offline: a reader's setup step, on the built zip, then every check that needs no network and no key.
#
#   bash simulate-lab.sh <brightline-lab-ch25.zip> <work folder>
#
# It unzips the zip as a reader would, checks it holds no answer key, puts brightline-ap/ under git and tags
# lab25-start, installs, runs every type check and offline test, and runs verify-tags.sh. Nothing here signs in,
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
cd "$WORK/brightline-lab-ch25" || exit 1
[ ! -e answer-key ] && row "the zip holds no answer key" "none" PASS || row "the zip holds no answer key" "none" FAIL
[ -z "$(find . -name node_modules -o -name .venv -o -name .wrangler | head -1)" ] && row "no node_modules, .venv or .wrangler" "none" PASS || row "no node_modules, .venv or .wrangler" "none" FAIL
[ -f LAB.md ] && [ -f README.md ] && row "LAB.md and README.md" "both" PASS || row "LAB.md and README.md" "both" FAIL
cd brightline-ap || exit 1

export GIT_AUTHOR_NAME="Lab reader" GIT_AUTHOR_EMAIL="reader@example.invalid"
export GIT_COMMITTER_NAME="Lab reader" GIT_COMMITTER_EMAIL="reader@example.invalid"
git init -q -b main && git add -A && git commit -q -m "Start from the end of Chapter 24" && git tag lab25-start
[ "$(git rev-parse lab25-start)" = "$(git rev-parse HEAD)" ] && row "Setup: first commit, tag lab25-start" "one commit" PASS || row "Setup: first commit, tag lab25-start" "one commit" FAIL

npm ci --no-audit --no-fund > "$LOG/npm-ci.txt" 2>&1 && row "npm ci" "installs" PASS || row "npm ci" "installs" FAIL
(cd py && uv sync --locked > "$LOG/uv-sync.txt" 2>&1) && row "cd py && uv sync --locked" "installs" PASS || row "cd py && uv sync --locked" "installs" FAIL
(cd py && uv run --locked python -m compileall -q brightline_ap > /dev/null 2>&1)

for s in typecheck typecheck:sdk typecheck:portal check:py typecheck:py typecheck:sdk:py typecheck:hosted:py typecheck:eval:py check:agent-config; do
  npm run -s "$s" > "$LOG/${s//:/-}.txt" 2>&1 && row "npm run $s" "clean" PASS || row "npm run $s" "clean" FAIL
done
npm run -s agent:build -- --check > "$LOG/agent-build.txt" 2>&1 && row "npm run agent:build -- --check" "up to date" PASS || row "npm run agent:build -- --check" "up to date" FAIL

check() { # name, expected, counter
  npm run -s "$1" > "$LOG/${1//:/-}.txt" 2>&1; local ok=$?; local n; n=$($3 "$LOG/${1//:/-}.txt")
  [ $ok -eq 0 ] && [ "${n:-0}" = "$2" ] && row "npm run $1" "$2 passed" PASS || row "npm run $1" "$2 passed (got ${n:-none})" FAIL
}
check test:hosted 32 count_vitest
check test:portal 54 count_vitest
check test:loop 32 count_vitest
check test:sdk 15 count_vitest
check test:eval 60 count_vitest
check test 4 count_node
check test:auth 30 count_node
check test:promptfoo 3 count_node
check test:hosted:py 7 count_pytest
check test:loop:py 22 count_pytest
check test:sdk:py 13 count_pytest
check test:eval:py 12 count_pytest
# The kit holds none of this lab's own tests yet: Tasks 1, 3 and 4 write them.
npm run -s test:output > "$LOG/test-output.txt" 2>&1 && row "npm run test:output" "no tests yet" PASS || row "npm run test:output" "no tests yet" FAIL
# No run is recorded, so the suite has nothing to replay: it must stop and say so, and never report a count.
npm run -s eval > "$LOG/eval.txt" 2>&1; [ $? -eq 2 ] && grep -q "no recorded run" "$LOG/eval.txt" && row "npm run eval" "stops: nothing recorded" PASS || row "npm run eval" "stops: nothing recorded" FAIL

[ "$(ls data/golden/invoices | wc -l | tr -d ' ')" = 15 ] && [ -f data/invoices/new/INV-8340.txt ] && row "15 golden invoices, and INV-8340 in new/" "15 + 1" PASS || row "15 golden invoices, and INV-8340 in new/" "15 + 1" FAIL
grep -q "^pass: 40$" data/golden/threshold.yaml && grep -q "^of: 41$" data/golden/threshold.yaml && row "the threshold" "40 of 41" PASS || row "the threshold" "40 of 41" FAIL
[ -f prompts/extract-invoice.v1.md ] && ! grep -q "including tax" prompts/extract-invoice.v1.md && row "the sentence Task 1 changes" "not there yet" PASS || row "the sentence Task 1 changes" "not there yet" FAIL
[ ! -e schemas ] && [ ! -e src/extract/gates.ts ] && [ ! -e src/extract/validate.ts ] && [ ! -e ports/openai/extract/extract.ts ] && row "nothing a reader makes is in the kit" "none" PASS || row "nothing a reader makes is in the kit" "none" FAIL
n=$(ls docs/chapter-25 | grep -cE '^(25\.([1-9]|1[01])|overview|README)\.md$'); [ "$n" = 13 ] && row "docs/chapter-25" "13 files" PASS || row "docs/chapter-25" "13 files (got $n)" FAIL
[ -z "$(git status --porcelain)" ] && row "the checks changed no tracked file" "clean" PASS || row "the checks changed no tracked file" "clean" FAIL

bash "$HERE/verify-tags.sh" "$PWD" > "$LOG/verify-tags.txt" 2>&1 && row "verify-tags.sh" "Lab 24 + Lab 25" PASS || row "verify-tags.sh" "Lab 24 + Lab 25" FAIL
sed 's/^/    /' "$LOG/verify-tags.txt"

echo
[ $FAILS -eq 0 ] && echo "simulate-lab: every offline check passed" || echo "simulate-lab: $FAILS check(s) failed; logs in $LOG"
[ $FAILS -eq 0 ]
