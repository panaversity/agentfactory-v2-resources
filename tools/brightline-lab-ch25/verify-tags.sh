#!/usr/bin/env bash
# Lab 25: is the reader's lab25-start what it should be?
#
#   bash verify-tags.sh <the reader's brightline-ap, after the setup step>
#
# - lab25-start exists and is the first commit, and the folder has nothing it does not track.
# - Lab 24's reference end state (tools/brightline-lab-ch24/end-state/brightline-ap, the files git tracks) is all
#   there with the same bytes, except the files Lab 25 merges into (MERGED, as build_lab25.py lists them) and
#   docs/chapter-25/, which sync_docs.py writes.
# - INV-8340 and every figure are whole: build_lab25.py check recomputes them from data/.
# - No recording is there yet: every run manifest says "recorded": false, and the only files that hold a response
#   are the three scripted ones, which say so. When the runs are recorded (record/README.md), change that check.
set -u
REPO=$(cd "$1" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
BASE=tools/brightline-lab-ch24/end-state/brightline-ap
FAILS=0
say() { echo "$1"; }
bad() { echo "FAIL: $1"; FAILS=$((FAILS + 1)); }
MERGED=".claude/settings.json AGENTS.md README.md opencode.jsonc package.json"

cd "$REPO" || exit 1
[ "$(git rev-list --count lab25-start 2>/dev/null)" = 1 ] && say "lab25-start is the first commit" || bad "lab25-start should be the first and only commit behind the tag"
[ -z "$(git ls-files .secrets)" ] && say "git tracks nothing in .secrets" || bad ".secrets is tracked"
untracked=$(git ls-files --others --exclude-standard | head -5)
[ -z "$untracked" ] && say "nothing in the folder is left out of git" || bad "files not tracked: $untracked"

same=0
while IFS= read -r rel; do
  case " $MERGED " in *" $rel "*) continue;; esac
  if git cat-file -e "lab25-start:$rel" 2>/dev/null; then
    if git show "lab25-start:$rel" | cmp -s - "$ROOT/$BASE/$rel"; then same=$((same + 1)); else bad "Lab 24's $rel changed"; fi
  else
    bad "Lab 24's $rel is missing at lab25-start"
  fi
done < <(git -C "$ROOT" ls-files "$BASE" | sed "s|^$BASE/||")
say "$same of Lab 24's files are unchanged at lab25-start"
for rel in $MERGED; do git cat-file -e "lab25-start:$rel" 2>/dev/null || bad "merged file $rel is missing"; done
grep -q '^## The suite (Chapter 24)$' AGENTS.md && grep -q "^## The extraction's gates (Chapter 25)$" AGENTS.md && say "AGENTS.md keeps Lab 24's sections and adds the gates'" || bad "AGENTS.md lost a section"

python3 -I "$HERE/build_lab25.py" check "$REPO" > /tmp/lab25-check.$$ 2>&1 && say "figures and fixtures: $(tail -1 /tmp/lab25-check.$$)" || { bad "build_lab25.py check"; cat /tmp/lab25-check.$$; }
rm -f /tmp/lab25-check.$$
n=0
while IFS= read -r m; do
  n=$((n + 1)); grep -q '"recorded": false' "$m" || bad "$m does not say recorded: false, and no run is recorded yet"
done < <(git ls-files | grep 'manifest\.json$')
say "$n run manifest(s), none recorded"
[ -z "$(git ls-files | grep -E '/(answers|extractions|verdicts)/')" ] && say "no answer, extraction or verdict file is shipped" || bad "a run file is shipped, and no run is recorded"
s=$(git ls-files tests/fixtures | xargs grep -l '"scripted": true' 2>/dev/null | sort | tr '\n' ' ')
[ "$s" = "tests/fixtures/openai/extract/incomplete.json tests/fixtures/openai/extract/refusal.json tests/fixtures/output/refusal.json " ] && say "three scripted fixtures, each marked" || bad "the scripted fixtures should be the three decisions allow, got: $s"
for f in prompts/extract-invoice.v2.md prompts/extract-invoice.v3.md schemas src/extract/validate.ts src/extract/gates.ts src/extract/api-schema.ts tests/output-gates.spec.ts ports/openai/extract/extract.ts py/tests/test_output.py; do
  [ ! -e "$f" ] || bad "$f is the reader's to make, and it is in the kit"
done
say "nothing a reader makes is in the kit"

[ $FAILS -eq 0 ] && echo "verify-tags: lab25-start is right" || echo "verify-tags: $FAILS problem(s)"
[ $FAILS -eq 0 ]
