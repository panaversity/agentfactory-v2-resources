#!/usr/bin/env bash
# Lab 26, offline: a reader's setup step, on the built zip, then every check that needs no network and no key.
#
#   bash simulate-lab.sh <brightline-lab-ch26.zip> <work folder>
#
# It unzips the zip as a reader would, checks it holds no answer key, puts brightline-ap/ under git and tags
# lab26-start, installs, runs every type check and offline test, and runs verify-tags.sh. Nothing here signs in,
# deploys or calls a model. No run is recorded yet, so the replay of Friday's run must stop and say so.
# Last, it writes decision E10's scripted fallback trace into the work folder, never into the kit, and replays
# it with the kit's own code, to prove the kit can read a trace of that shape.
set -u
ZIP=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
WORK=$2
HERE=$(cd "$(dirname "$0")" && pwd)
FAILS=0
row() { printf '%-56s %-26s %s\n' "$1" "$2" "$3"; [ "$3" = PASS ] || FAILS=$((FAILS + 1)); }
count_vitest() { sed -n 's/.*Tests  *\([0-9][0-9]*\) passed.*/\1/p' "$1" | tail -1; }
count_pytest() { sed -n 's/^\([0-9][0-9]*\) passed.*/\1/p' "$1" | tail -1; }
count_node() { sed -n 's/^[ℹ#] pass \([0-9][0-9]*\)$/\1/p' "$1" | tail -1; }

rm -rf "$WORK"; mkdir -p "$WORK/logs"
WORK=$(cd "$WORK" && pwd); LOG="$WORK/logs"
(cd "$WORK" && unzip -q "$ZIP") || { echo "cannot unzip $ZIP"; exit 1; }
cd "$WORK/brightline-lab-ch26" || exit 1
[ ! -e answer-key ] && row "the zip holds no answer key" "none" PASS || row "the zip holds no answer key" "none" FAIL
[ -z "$(find . -name node_modules -o -name .venv -o -name .wrangler -o -name __pycache__ | head -1)" ] && row "no node_modules, .venv, .wrangler or __pycache__" "none" PASS || row "no node_modules, .venv, .wrangler or __pycache__" "none" FAIL
[ -f LAB.md ] && [ -f README.md ] && row "LAB.md and README.md" "both" PASS || row "LAB.md and README.md" "both" FAIL
cd brightline-ap || exit 1

export GIT_AUTHOR_NAME="Lab reader" GIT_AUTHOR_EMAIL="reader@example.invalid"
export GIT_COMMITTER_NAME="Lab reader" GIT_COMMITTER_EMAIL="reader@example.invalid"
git init -q -b main && git add -A && git commit -q -m "Start from the end of Chapter 25" && git tag lab26-start
[ "$(git rev-parse lab26-start)" = "$(git rev-parse HEAD)" ] && row "Setup: first commit, tag lab26-start" "one commit" PASS || row "Setup: first commit, tag lab26-start" "one commit" FAIL
[ -z "$(git ls-files .secrets)" ] && row "git tracks nothing in .secrets/" "none" PASS || row "git tracks nothing in .secrets/" "none" FAIL

npm ci --no-audit --no-fund > "$LOG/npm-ci.txt" 2>&1 && row "npm ci" "installs" PASS || row "npm ci" "installs" FAIL
(cd py && uv sync --locked > "$LOG/uv-sync.txt" 2>&1) && row "cd py && uv sync --locked" "installs" PASS || row "cd py && uv sync --locked" "installs" FAIL

for s in typecheck typecheck:sdk typecheck:portal check:py typecheck:py typecheck:sdk:py typecheck:hosted:py typecheck:eval:py check:agent-config; do
  npm run -s "$s" > "$LOG/${s//:/-}.txt" 2>&1 && row "npm run $s" "clean" PASS || row "npm run $s" "clean" FAIL
done
npm run -s agent:build -- --check > "$LOG/agent-build.txt" 2>&1 && grep -q "ap-worker.v2.md" "$LOG/agent-build.txt" && row "npm run agent:build -- --check" "built from v2" PASS || row "npm run agent:build -- --check" "built from v2" FAIL

check() { # name, expected, counter
  npm run -s "$1" > "$LOG/${1//:/-}.txt" 2>&1; local ok=$?; local n; n=$($3 "$LOG/${1//:/-}.txt")
  [ $ok -eq 0 ] && [ "${n:-0}" = "$2" ] && row "npm run $1" "$2 passed" PASS || row "npm run $1" "$2 passed (got ${n:-none})" FAIL
}
check test:session 15 count_vitest
check test:hosted 32 count_vitest
check test:portal 55 count_vitest
check test:loop 32 count_vitest
check test:sdk 15 count_vitest
check test:eval 61 count_vitest
check test:output 62 count_vitest
check test:port 10 count_vitest
check test 4 count_node
check test:auth 30 count_node
check test:promptfoo 3 count_node
check test:hosted:py 7 count_pytest
check test:loop:py 22 count_pytest
check test:sdk:py 13 count_pytest
check test:eval:py 11 count_pytest
check test:output:py 12 count_pytest
# No run is recorded: each replay must stop and say so, and never print a count.
npm run -s eval > "$LOG/eval.txt" 2>&1; [ $? -eq 2 ] && grep -q "no recorded run" "$LOG/eval.txt" && row "npm run eval" "stops: nothing recorded" PASS || row "npm run eval" "stops: nothing recorded" FAIL
npm run -s replay -- traces/month-end-drift.jsonl > "$LOG/replay.txt" 2>&1; [ $? -eq 2 ] && grep -q "No recorded run" "$LOG/replay.txt" && row "npm run replay (Friday's run)" "stops: nothing recorded" PASS || row "npm run replay (Friday's run)" "stops: nothing recorded" FAIL
# A live session must refuse to start: the kit's prices are empty, and nothing here has a key.
npm run -s month-end > "$LOG/month-end.txt" 2>&1; [ $? -eq 1 ] && grep -q "Fill in prices" "$LOG/month-end.txt" && row "npm run month-end" "refuses: no prices" PASS || row "npm run month-end" "refuses: no prices" FAIL

n=$(tail -n +2 data-month-end/invoices.csv | grep -c ',open$'); [ "$n" = 20 ] && row "data-month-end: open invoices" "20" PASS || row "data-month-end: open invoices" "20 (got $n)" FAIL
n=$(tail -n +2 data/invoices.csv | grep -c ',open$'); [ "$n" = 16 ] && row "data/ is unchanged: open invoices" "16" PASS || row "data/ is unchanged: open invoices" "16 (got $n)" FAIL
n=$(grep -c '"tool"' sessions/month-end-tool-results.jsonl); [ "$n" = 62 ] && row "the scripted session's tool results" "62 calls" PASS || row "the scripted session's tool results" "62 calls (got $n)" FAIL
grep -q '^> Tell me which open invoices are a problem, and why, with the policy line for each\.$' sessions/month-end.md && row "Dave's request, word for word" "in the session" PASS || row "Dave's request, word for word" "in the session" FAIL
! grep -q "for each" prompts/ap-worker.v2.md && ! grep -q "for each" agents/ap-worker.md && row "the instructions do not say \"for each\"" "not there yet" PASS || row "the instructions do not say \"for each\"" "not there yet" FAIL
[ ! -e traces/month-end-drift.jsonl ] && row "Friday's trace" "not shipped: not recorded" PASS || row "Friday's trace" "not shipped: not recorded" FAIL
head -1 traces/hosted-month-end-events.jsonl | grep -q '"scripted": true' && [ "$(grep -c '"type": "agent.thread_context_compacted"' traces/hosted-month-end-events.jsonl)" = 1 ] && row "the hosted events" "scripted, one compaction" PASS || row "the hosted events" "scripted, one compaction" FAIL
[ ! -e src/loop/memory.ts ] && [ ! -e src/loop/compaction.ts ] && [ ! -e prompts/ap-worker.v3.md ] && [ ! -e tests/fixtures/review ] && [ ! -e src/sdk/vendor-lookup.ts ] && ! grep -q checkReview src/hosted/check-triage.ts && row "nothing a reader makes is in the kit" "none" PASS || row "nothing a reader makes is in the kit" "none" FAIL
n=$(ls docs/chapter-26 | grep -cE '^(26\.[1-8]|overview|README)\.md$'); [ "$n" = 10 ] && row "docs/chapter-26" "10 files" PASS || row "docs/chapter-26" "10 files (got $n)" FAIL
[ -z "$(git status --porcelain)" ] && row "the checks changed no tracked file" "clean" PASS || row "the checks changed no tracked file" "clean" FAIL

bash "$HERE/verify-tags.sh" "$PWD" > "$LOG/verify-tags.txt" 2>&1 && row "verify-tags.sh" "Lab 25 + Lab 26" PASS || row "verify-tags.sh" "Lab 25 + Lab 26" FAIL
sed 's/^/    /' "$LOG/verify-tags.txt"

# Decision E10's fallback, written OUTSIDE the kit: can the kit's own code read a trace of this shape?
python3 -I "$HERE/build_lab26.py" scripted-drift "$PWD" "$WORK/scripted-drift.jsonl" > "$LOG/scripted-drift.txt" 2>&1
npm run -s replay -- "$WORK/scripted-drift.jsonl" --removals > "$LOG/replay-scripted.txt" 2>&1
grep -q '^SCRIPTED, NOT RECORDED' "$LOG/replay-scripted.txt" && grep -q '^Turns: 63' "$LOG/replay-scripted.txt" && grep -q '^Open invoices: 20$' "$LOG/replay-scripted.txt" && grep -q 'turn [0-9]*: summary' "$LOG/replay-scripted.txt" \
  && row "E10's fallback trace replays (outside the kit)" "63 turns, 20, 1 summary" PASS || row "E10's fallback trace replays (outside the kit)" "63 turns, 20, 1 summary" FAIL
[ -z "$(git status --porcelain)" ] && [ ! -e traces/month-end-drift.jsonl ] && row "the fallback left the kit alone" "clean" PASS || row "the fallback left the kit alone" "clean" FAIL

echo
[ $FAILS -eq 0 ] && echo "simulate-lab: every offline check passed" || echo "simulate-lab: $FAILS check(s) failed; logs in $LOG"
[ $FAILS -eq 0 ]
