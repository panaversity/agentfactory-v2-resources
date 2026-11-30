#!/usr/bin/env bash
# Lab 27: is the reader's lab27-start what it should be?
#
#   bash verify-tags.sh <the reader's brightline-ap, after the setup step>
#
# - lab27-start exists and is the first commit, and the folder has nothing it does not track.
# - Lab 26's reference end state (tools/brightline-lab-ch26/end-state/brightline-ap, the files git tracks) is all
#   there with the same bytes, except the files Lab 27 merges into (MERGED, as build_lab27.py lists them).
# - The data and every figure are whole: build_lab27.py check recomputes them, Lab 26's included.
# - No recording is there yet: no Monday's run, no broken trace, no port fixture. The only files that stand in
#   for a run are Lab 25's three and Lab 26's two, each marked scripted. When the runs are recorded
#   (record/README.md), change these checks.
set -u
REPO=$(cd "$1" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
BASE=tools/brightline-lab-ch26/end-state/brightline-ap
FAILS=0
say() { echo "$1"; }
bad() { echo "FAIL: $1"; FAILS=$((FAILS + 1)); }
MERGED=".claude/settings.json .gitignore AGENTS.md README.md opencode.jsonc package.json scripts/check-review.ts scripts/replay.ts scripts/sdk-month-end.ts traces/README.md tsconfig.json tsconfig.loop.json tsconfig.sdk.json"
listed=$(python3 -I -c "import ast,sys; t=open(sys.argv[1]).read(); print(' '.join(ast.literal_eval(t.split('MERGED = ',1)[1].split(']',1)[0]+']')))" "$HERE/build_lab27.py")
[ "$listed" = "$MERGED" ] && say "MERGED here is build_lab27.py's list" || bad "MERGED differs from build_lab27.py's: $listed"

cd "$REPO" || exit 1
[ "$(git rev-list --count lab27-start 2>/dev/null)" = 1 ] && say "lab27-start is the first commit" || bad "lab27-start should be the first and only commit behind the tag"
[ "$(git log -1 --format=%s lab27-start 2>/dev/null)" = "Start from the end of Chapter 26" ] && say "its message is \"Start from the end of Chapter 26\"" || bad "the first commit's message is not \"Start from the end of Chapter 26\""
[ -z "$(git ls-files .secrets)" ] && say "git tracks nothing in .secrets" || bad ".secrets is tracked"
untracked=$(git ls-files --others --exclude-standard | head -5)
[ -z "$untracked" ] && say "nothing in the folder is left out of git" || bad "files not tracked: $untracked"

same=0
while IFS= read -r rel; do
  case " $MERGED " in *" $rel "*) continue;; esac
  if git cat-file -e "lab27-start:$rel" 2>/dev/null; then
    if git show "lab27-start:$rel" | cmp -s - "$ROOT/$BASE/$rel"; then same=$((same + 1)); else bad "Lab 26's $rel changed"; fi
  else
    bad "Lab 26's $rel is missing at lab27-start"
  fi
done < <(git -C "$ROOT" ls-files --cached --others --exclude-standard "$BASE" | sed "s|^$BASE/||")
say "$same of Lab 26's files are unchanged at lab27-start"
for rel in $MERGED; do git cat-file -e "lab27-start:$rel" 2>/dev/null || bad "merged file $rel is missing"; done
grep -q '^## The long session (Chapter 26)$' AGENTS.md && grep -q '^## Who decides each step (Chapter 27)$' AGENTS.md && say "AGENTS.md keeps Lab 26's section and adds Lab 27's" || bad "AGENTS.md lost a section"
grep -q '^## Agent architecture (Chapter 27)$' README.md && say "README.md has Lab 27's section, with Dave's three needs" || bad "README.md has no Lab 27 section"

python3 -I "$HERE/build_lab27.py" check "$REPO" > "${TMPDIR:-/tmp}/lab27-check.$$" 2>&1 && say "figures and files: $(tail -1 "${TMPDIR:-/tmp}/lab27-check.$$")" || { bad "build_lab27.py check"; cat "${TMPDIR:-/tmp}/lab27-check.$$"; }
rm -f "${TMPDIR:-/tmp}/lab27-check.$$"
[ -z "$(git ls-files traces | grep -v -e '^traces/README.md$' -e '^traces/hosted-month-end-events.jsonl$' -e '^traces/failure-modes/' -e '^traces/broken/README.md$')" ] && say "no trace of a run is shipped" || bad "a trace is shipped, and no run is recorded"
[ -z "$(git ls-files tests/fixtures/openai/month-end | grep -v -e 'README.md$' -e 'manifest.json$')" ] && say "no port fixture is shipped" || bad "a port fixture is shipped, and none is recorded"
s=$(git ls-files tests/fixtures traces | grep -v 'README.md$' | xargs grep -l '"scripted": true' 2>/dev/null | sort | tr '\n' ' ')
[ "$s" = "tests/fixtures/compaction/empty-summary.json tests/fixtures/openai/extract/incomplete.json tests/fixtures/openai/extract/refusal.json tests/fixtures/output/refusal.json traces/hosted-month-end-events.jsonl " ] && say "five scripted files, each marked: Lab 25's three and Lab 26's two. Lab 27 adds none" || bad "the scripted files should be Lab 25's three and Lab 26's two, got: $s"
for f in prompts/month-end-judge.v1.md prompts/month-end-judge-no-po.v1.md prompts/month-end-orchestrator.v1.md prompts/subagent-po-lookup.v1.md prompts/subagent-policy-search.v1.md prompts/subagent-vendor-lookup.v1.md \
         tests/workflow.spec.ts tests/orchestrator.spec.ts tests/run-rows.spec.ts tests/architecture-helpers.ts ports/openai/month_end/orchestrator.py ports/openai/month_end/run_fixture.py; do
  [ ! -e "$f" ] || bad "$f is the reader's to make, and it is in the kit"
done
grep -q "export const BUILT = false" src/workflows/month-end.ts && ! grep -q "maxTurns" src/agents/month-end-orchestrator.ts && say "both builds are stubs" || bad "a build is not a stub"
say "nothing a reader makes is in the kit"
n=$(ls docs/chapter-27 | grep -cE '^(27\.[1-7]|overview|README)\.md$'); [ "$n" = 9 ] && say "docs/chapter-27 holds 9 files" || bad "docs/chapter-27 should hold 9 files, got $n"

[ $FAILS -eq 0 ] && echo "verify-tags: lab27-start is right" || echo "verify-tags: $FAILS problem(s)"
[ $FAILS -eq 0 ]
