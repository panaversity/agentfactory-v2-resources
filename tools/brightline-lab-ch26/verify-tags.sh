#!/usr/bin/env bash
# Lab 26: is the reader's lab26-start what it should be?
#
#   bash verify-tags.sh <the reader's brightline-ap, after the setup step>
#
# - lab26-start exists and is the first commit, and the folder has nothing it does not track.
# - Lab 25's reference end state (tools/brightline-lab-ch25/end-state/brightline-ap, the files git tracks) is all
#   there with the same bytes, except the files Lab 26 merges into (MERGED, as build_lab26.py lists them) and
#   docs/chapter-26/, which sync_docs.py writes.
# - The April 30 data and every figure are whole: build_lab26.py check recomputes them from data/.
# - No recording is there yet. Friday's trace is not shipped. The only files Lab 26 adds that stand in for a
#   run are the two scripted ones, which say so. When the runs are recorded (record/README.md), change that check.
set -u
REPO=$(cd "$1" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
BASE=tools/brightline-lab-ch25/end-state/brightline-ap
FAILS=0
say() { echo "$1"; }
bad() { echo "FAIL: $1"; FAILS=$((FAILS + 1)); }
MERGED=".claude/settings.json .gitignore AGENTS.md README.md opencode.jsonc package.json py/brightline_ap/practice_connector.py tsconfig.json tsconfig.loop.json"

cd "$REPO" || exit 1
[ "$(git rev-list --count lab26-start 2>/dev/null)" = 1 ] && say "lab26-start is the first commit" || bad "lab26-start should be the first and only commit behind the tag"
[ -z "$(git ls-files .secrets)" ] && say "git tracks nothing in .secrets" || bad ".secrets is tracked"
untracked=$(git ls-files --others --exclude-standard | head -5)
[ -z "$untracked" ] && say "nothing in the folder is left out of git" || bad "files not tracked: $untracked"

same=0
while IFS= read -r rel; do
  case " $MERGED " in *" $rel "*) continue;; esac
  if git cat-file -e "lab26-start:$rel" 2>/dev/null; then
    if git show "lab26-start:$rel" | cmp -s - "$ROOT/$BASE/$rel"; then same=$((same + 1)); else bad "Lab 25's $rel changed"; fi
  else
    bad "Lab 25's $rel is missing at lab26-start"
  fi
done < <(git -C "$ROOT" ls-files "$BASE" | sed "s|^$BASE/||")
say "$same of Lab 25's files are unchanged at lab26-start"
for rel in $MERGED; do git cat-file -e "lab26-start:$rel" 2>/dev/null || bad "merged file $rel is missing"; done
grep -q "^## The extraction's gates (Chapter 25)$" AGENTS.md && grep -q '^## The long session (Chapter 26)$' AGENTS.md && say "AGENTS.md keeps Lab 25's sections and adds the long session's" || bad "AGENTS.md lost a section"
git show lab26-start:.gitignore | grep -q '^data/memory/$' && say "git ignores data/memory/" || bad "data/memory/ is not in .gitignore"

python3 -I "$HERE/build_lab26.py" check "$REPO" > /tmp/lab26-check.$$ 2>&1 && say "figures and files: $(tail -1 /tmp/lab26-check.$$)" || { bad "build_lab26.py check"; cat /tmp/lab26-check.$$; }
rm -f /tmp/lab26-check.$$
[ -z "$(git ls-files traces | grep -v -e '^traces/README.md$' -e '^traces/hosted-month-end-events.jsonl$' -e '^traces/failure-modes/')" ] && say "no trace of a run is shipped" || bad "a trace is shipped, and no run is recorded"
s=$(git ls-files tests/fixtures traces | grep -v 'README.md$' | xargs grep -l '"scripted": true' 2>/dev/null | sort | tr '\n' ' ')
[ "$s" = "tests/fixtures/compaction/empty-summary.json tests/fixtures/openai/extract/incomplete.json tests/fixtures/openai/extract/refusal.json tests/fixtures/output/refusal.json traces/hosted-month-end-events.jsonl " ] && say "five scripted files, each marked: Lab 25's three, the hosted events and the empty summary" || bad "the scripted files should be Lab 25's three and Lab 26's two, got: $s"
for f in prompts/ap-worker.v3.md src/loop/memory.ts src/loop/compaction.ts prompts/month-end-summary.v1.md tests/fixtures/review tests/review.spec.ts src/sdk/vendor-lookup.ts scripts/check-review.ts; do
  [ ! -e "$f" ] || bad "$f is the reader's to make, and it is in the kit"
done
say "nothing a reader makes is in the kit"

[ $FAILS -eq 0 ] && echo "verify-tags: lab26-start is right" || echo "verify-tags: $FAILS problem(s)"
[ $FAILS -eq 0 ]
