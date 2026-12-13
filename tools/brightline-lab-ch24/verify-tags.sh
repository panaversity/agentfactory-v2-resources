#!/usr/bin/env bash
# Lab 24: is the reader's lab24-start what it should be?
#
#   bash verify-tags.sh <the reader's brightline-ap, after Task 1's step 1>
#
# - lab24-start exists and is the first commit, and the folder has nothing it does not track.
# - Lab 23's reference end state (tools/brightline-lab-ch23/end-state/brightline-ap, the files git tracks) is all
#   there with the same bytes, except the files Lab 24 merges into (MERGED, as build_lab24.py lists them).
# - The golden set is whole: build_lab24.py check recomputes it from data/.
# - No recording is there yet: every run folder's manifest says "recorded": false. When the runs are recorded
#   (record/README.md), change that check to expect true.
set -u
REPO=$(cd "$1" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
BASE=tools/brightline-lab-ch23/end-state/brightline-ap
FAILS=0
say() { echo "$1"; }
bad() { echo "FAIL: $1"; FAILS=$((FAILS + 1)); }
MERGED=".claude/settings.json AGENTS.md README.md agents/ap-worker.md opencode.jsonc package.json py/pyproject.toml py/uv.lock tests/agent-config.spec.ts"

cd "$REPO" || exit 1
[ "$(git rev-list --count lab24-start 2>/dev/null)" = 1 ] && say "lab24-start is the first commit" || bad "lab24-start should be the first and only commit behind the tag"
[ -z "$(git ls-files .secrets)" ] && say "git tracks nothing in .secrets" || bad ".secrets is tracked"
untracked=$(git ls-files --others --exclude-standard | head -5)
[ -z "$untracked" ] && say "nothing in the folder is left out of git" || bad "files not tracked: $untracked"

same=0
while IFS= read -r rel; do
  case " $MERGED " in *" $rel "*) continue;; esac
  if git cat-file -e "lab24-start:$rel" 2>/dev/null; then
    if git show "lab24-start:$rel" | cmp -s - "$ROOT/$BASE/$rel"; then same=$((same + 1)); else bad "Lab 23's $rel changed"; fi
  else
    bad "Lab 23's $rel is missing at lab24-start"
  fi
done < <(git -C "$ROOT" ls-files "$BASE" | sed "s|^$BASE/||")
say "$same of Lab 23's files are unchanged at lab24-start"
for rel in $MERGED; do git cat-file -e "lab24-start:$rel" 2>/dev/null || bad "merged file $rel is missing"; done
grep -q '^## Hosted agents' AGENTS.md && grep -q '^## The suite (Chapter 24)$' AGENTS.md && say "AGENTS.md keeps Lab 23's sections and adds the suite's" || bad "AGENTS.md lost a section"

python3 -I "$HERE/build_lab24.py" check "$REPO" > /tmp/lab24-check.$$ 2>&1 && say "golden set: $(tail -1 /tmp/lab24-check.$$)" || { bad "build_lab24.py check"; cat /tmp/lab24-check.$$; }
rm -f /tmp/lab24-check.$$
n=0
while IFS= read -r m; do
  n=$((n + 1)); grep -q '"recorded": false' "$m" || bad "$m does not say recorded: false, and no run is recorded yet"
done < <(git ls-files | grep 'manifest\.json$')
say "$n run manifest(s), none recorded"
[ -z "$(git ls-files | grep -E '/(answers|extractions|verdicts)/')" ] && say "no answer, extraction or verdict file is shipped" || bad "a run file is shipped, and no run is recorded"

[ $FAILS -eq 0 ] && echo "verify-tags: lab24-start is right" || echo "verify-tags: $FAILS problem(s)"
[ $FAILS -eq 0 ]
