#!/usr/bin/env bash
# Lab 27, offline: a reader's setup step, on the built zip, then every check that needs no network and no key.
#
#   bash simulate-lab.sh <brightline-lab-ch27.zip> <work folder>
#
# It unzips the zip as a reader would, checks it holds no answer key, puts brightline-ap/ under git and tags
# lab27-start, installs, runs every type check and offline test, and runs verify-tags.sh. Nothing here signs in,
# deploys or calls a model. No run is recorded yet, so each replay of a lab trace must stop and say so.
# Last, it writes decision E10's scripted stand-ins into the work folder, never into the kit, and reads them
# with the kit's own code, to prove the kit can replay and check traces of those shapes.
set -u
ZIP=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
WORK=$2
HERE=$(cd "$(dirname "$0")" && pwd)
FAILS=0
row() { printf '%-56s %-30s %s\n' "$1" "$2" "$3"; [ "$3" = PASS ] || FAILS=$((FAILS + 1)); }
count_vitest() { sed -n 's/.*Tests  *\([0-9][0-9]*\) passed.*/\1/p' "$1" | tail -1; }
count_pytest() { sed -n 's/^\([0-9][0-9]*\) passed.*/\1/p' "$1" | tail -1; }
count_node() { sed -n 's/^[ℹ#] pass \([0-9][0-9]*\)$/\1/p' "$1" | tail -1; }

rm -rf "$WORK"; mkdir -p "$WORK/logs"
WORK=$(cd "$WORK" && pwd); LOG="$WORK/logs"
(cd "$WORK" && unzip -q "$ZIP") || { echo "cannot unzip $ZIP"; exit 1; }
cd "$WORK/brightline-lab-ch27" || exit 1
[ ! -e answer-key ] && row "the zip holds no answer key" "none" PASS || row "the zip holds no answer key" "none" FAIL
[ -z "$(find . -name node_modules -o -name .venv -o -name .wrangler -o -name __pycache__ | head -1)" ] && row "no node_modules, .venv, .wrangler or __pycache__" "none" PASS || row "no node_modules, .venv, .wrangler or __pycache__" "none" FAIL
[ -f LAB.md ] && [ -f README.md ] && row "LAB.md and README.md" "both" PASS || row "LAB.md and README.md" "both" FAIL
cd brightline-ap || exit 1

export GIT_AUTHOR_NAME="Lab reader" GIT_AUTHOR_EMAIL="reader@example.invalid"
export GIT_COMMITTER_NAME="Lab reader" GIT_COMMITTER_EMAIL="reader@example.invalid"
git init -q -b main && git add -A && git commit -q -m "Start from the end of Chapter 26" && git tag lab27-start
[ "$(git rev-parse lab27-start)" = "$(git rev-parse HEAD)" ] && row "Setup: first commit, tag lab27-start" "one commit" PASS || row "Setup: first commit, tag lab27-start" "one commit" FAIL
[ -z "$(git ls-files .secrets)" ] && row "git tracks nothing in .secrets/" "none" PASS || row "git tracks nothing in .secrets/" "none" FAIL

npm ci --no-audit --no-fund > "$LOG/npm-ci.txt" 2>&1 && row "npm ci" "installs" PASS || row "npm ci" "installs" FAIL
(cd py && uv sync --locked > "$LOG/uv-sync.txt" 2>&1) && row "cd py && uv sync --locked" "installs" PASS || row "cd py && uv sync --locked" "installs" FAIL

for s in typecheck typecheck:sdk typecheck:portal check:py typecheck:py typecheck:sdk:py typecheck:hosted:py typecheck:eval:py check:agent-config; do
  npm run -s "$s" > "$LOG/${s//:/-}.txt" 2>&1 && row "npm run $s" "clean" PASS || row "npm run $s" "clean" FAIL
done

check() { # name, expected, counter
  npm run -s "$1" > "$LOG/${1//:/-}.txt" 2>&1; local ok=$?; local n; n=$($3 "$LOG/${1//:/-}.txt")
  [ $ok -eq 0 ] && [ "${n:-0}" = "$2" ] && row "npm run $1" "$2 passed" PASS || row "npm run $1" "$2 passed (got ${n:-none})" FAIL
}
check test:architecture 12 count_vitest
check test:port:py 2 count_pytest
check test:session 45 count_vitest
check test:sdk 20 count_vitest
check test:output 62 count_vitest
check test:port 10 count_vitest
check test:eval 61 count_vitest
check test:hosted 32 count_vitest
check test:portal 55 count_vitest
check test:loop 32 count_vitest
check test 4 count_node
check test:auth 30 count_node
check test:promptfoo 3 count_node
check test:output:py 12 count_pytest
check test:eval:py 11 count_pytest
check test:hosted:py 7 count_pytest
check test:loop:py 22 count_pytest
check test:sdk:py 13 count_pytest

# No run is recorded: each replay and each check must stop and say so, and never print a count.
for t in traces/month-end-pass.jsonl traces/broken/trace-1.jsonl traces/broken/trace-2.jsonl traces/broken/trace-3.jsonl; do
  npm run -s replay -- "$t" > "$LOG/replay.txt" 2>&1; [ $? -eq 2 ] && grep -q "No recorded run" "$LOG/replay.txt" && row "npm run replay -- $t" "stops: nothing recorded" PASS || row "npm run replay -- $t" "stops: nothing recorded" FAIL
done
npm run -s check:review -- traces/month-end-pass.jsonl > "$LOG/check-review.txt" 2>&1; [ $? -eq 2 ] && row "npm run check:review (Monday's run)" "stops: nothing recorded" PASS || row "npm run check:review (Monday's run)" "stops: nothing recorded" FAIL
# Both builds are stubs, so neither live runner starts.
npm run -s month-end:workflow > "$LOG/workflow.txt" 2>&1; [ $? -eq 1 ] && grep -q "still the kit's stub" "$LOG/workflow.txt" && row "npm run month-end:workflow" "refuses: a stub" PASS || row "npm run month-end:workflow" "refuses: a stub" FAIL
npm run -s month-end:orchestrator > "$LOG/orchestrator.txt" 2>&1; [ $? -eq 1 ] && grep -q "still the kit's stub" "$LOG/orchestrator.txt" && row "npm run month-end:orchestrator" "refuses: a stub" PASS || row "npm run month-end:orchestrator" "refuses: a stub" FAIL

n=$(tail -n +2 data-month-end/invoices.csv | grep -c ',open$'); [ "$n" = 20 ] && row "data-month-end: open invoices (Lab 26's)" "20" PASS || row "data-month-end: open invoices (Lab 26's)" "20 (got $n)" FAIL
n=$(tail -n +2 data-unusual-vendor/invoices.csv | grep -c ',open$'); grep -q '^INV-8344,V011,' data-unusual-vendor/invoices.csv && [ "$n" = 1 ] && ! grep -q '^V011,' data-unusual-vendor/vendors.csv \
  && row "data-unusual-vendor: one invoice, vendor not listed" "INV-8344, V011" PASS || row "data-unusual-vendor: one invoice, vendor not listed" "INV-8344, V011" FAIL
grep -q '^1\. \*\*The requirement\.\*\* Every open invoice gets a decision' README.md && grep -q '^3\. \*\*The audit need\.\*\*' README.md && row "README.md: Dave's three needs" "there" PASS || row "README.md: Dave's three needs" "there" FAIL
n=$(grep -c "^| [A-Z][a-z].* | | | | Monday's run: <br>The workflow: <br>The orchestrator: | |$" docs/architecture.md); [ "$n" = 8 ] && row "docs/architecture.md: eight empty step rows" "8" PASS || row "docs/architecture.md: eight empty step rows" "8 (got $n)" FAIL
n=$(ls docs/chapter-27 | grep -cE '^(27\.[1-7]|overview|README)\.md$'); [ "$n" = 9 ] && row "docs/chapter-27" "9 files" PASS || row "docs/chapter-27" "9 files (got $n)" FAIL
[ -z "$(git status --porcelain)" ] && row "the checks changed no tracked file" "clean" PASS || row "the checks changed no tracked file" "clean" FAIL

bash "$HERE/verify-tags.sh" "$PWD" > "$LOG/verify-tags.txt" 2>&1 && row "verify-tags.sh" "Lab 26 + Lab 27" PASS || row "verify-tags.sh" "Lab 26 + Lab 27" FAIL
sed 's/^/    /' "$LOG/verify-tags.txt"

# Decision E10's stand-ins, written OUTSIDE the kit: can the kit's own code read traces of these shapes?
S="$WORK/scripted"
python3 -I "$HERE/build_lab27.py" scripted "$PWD" "$S" > "$LOG/scripted.txt" 2>&1 && row "build_lab27.py scripted (outside the kit)" "written" PASS || row "build_lab27.py scripted (outside the kit)" "written" FAIL
npm run -s replay -- "$S/month-end-pass.jsonl" > "$LOG/r-pass.txt" 2>&1
grep -q '^SCRIPTED, NOT RECORDED' "$LOG/r-pass.txt" && grep -q '^Open invoices: 20$' "$LOG/r-pass.txt" && npm run -s check:review -- "$S/month-end-pass.jsonl" 2>&1 | grep -q "20 of 20 invoices pass" \
  && row "a pass trace of that shape replays and passes" "20 open, the check passes" PASS || row "a pass trace of that shape replays and passes" "20 open, the check passes" FAIL
npm run -s replay -- "$S/trace-1.jsonl" --end > "$LOG/r-1.txt" 2>&1
grep -q "not a limit stop" "$LOG/r-1.txt" && grep -q "times in a row" "$LOG/r-1.txt" && row "trace 1's shape: a repeat, no limit stop" "read" PASS || row "trace 1's shape: a repeat, no limit stop" "read" FAIL
call=$(sed -n 's/.*scripted trace-2: {"call": "\([^"]*\)".*/\1/p' "$LOG/scripted.txt")
npm run -s replay -- "$S/trace-2.jsonl" --first-request "$call" > "$LOG/r-2.txt" 2>&1
grep -q "4 part(s)" "$LOG/r-2.txt" && row "trace 2's shape: the parent's turns in a first request" "read" PASS || row "trace 2's shape: the parent's turns in a first request" "read" FAIL
npm run -s check:review -- "$S/trace-3.jsonl" > "$LOG/r-3.txt" 2>&1; [ $? -ne 0 ] && grep -q "The review FAILS" "$LOG/r-3.txt" && row "trace 3's shape: the check fails it" "read" PASS || row "trace 3's shape: the check fails it" "read" FAIL
[ -z "$(git status --porcelain)" ] && [ ! -e traces/month-end-pass.jsonl ] && [ ! -e traces/broken/trace-1.jsonl ] && row "the stand-ins left the kit alone" "clean" PASS || row "the stand-ins left the kit alone" "clean" FAIL

echo
[ $FAILS -eq 0 ] && echo "simulate-lab: every offline check passed" || echo "simulate-lab: $FAILS check(s) failed; logs in $LOG"
[ $FAILS -eq 0 ]
