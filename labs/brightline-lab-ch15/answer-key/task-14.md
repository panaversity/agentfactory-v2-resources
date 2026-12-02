# Lab 15 answer key: Task 14. An architecture check

The answers for Task 14 of Lab 15, in Chapter 15 of *The AI Agent Factory*, Second Edition. Every name, number and company in this lab is invented.

**How this key is used.** Open this file in a text editor, never in the coding agent. An agent that can read the answers is not tested by them.

**Step 1, the prediction.** No check that blocks. The tests check results, not which file worked out the date, so a correct date worked out in another file passes them. The type check checks types. The AI review may notice it, but it does not block. That is why the rule needs its own check.

**Your rules.** You decide them, so yours may differ in wording and number. They should say the same five things:

```text
1. Only src/ap-client.ts and py/brightline_ap/api_client.py call
   the AP system (fetch, httpx).                                        Check: architecture
2. Only src/ap-client.ts, py/brightline_ap/api_client.py and
   scripts/ap-api.ts, the practice server, read AP_API_KEY.             Check: architecture
3. Only src/due-date.ts and py/brightline_ap/due_date.py work out
   dates.                                                               Check: architecture
4. Files in src/ never import from scripts/.                            Check: architecture
5. Nothing writes files, and nothing writes to data/.                   Check: architecture, and the setting
```

**Step 3, on `main`.** The script passes: "Every rule in ARCHITECTURE.md holds." If yours failed, the usual cause is a search for `new Date`, which `src/schemas.ts` uses to check that a date is real, not to work one out. The right fix is to search for what working out a date needs, the `Date` setters and getters such as `setUTCDate(` and `getUTCDay(`, and in Python `timedelta` and `.weekday(`, and to write down why. `py/brightline_ap/schemas.py` imports `date` for the same reason as `src/schemas.ts`, so a search for `date` alone fails there too. The wrong fix is to add `src/schemas.ts` to the allowed files without a reason.

**Step 4, the deliberate break.** The script fails with exit code 1 and names the rule about the AP system, the file and the line of the new call. With the function added at the end of `src/due-by-friday.ts`, the reference script prints:

```text
rule 1: src/due-by-friday.ts:49:  const res = await fetch(`${baseUrl}/invoices?status=open`, { headers: { "X-API-Key": key } });
A change crosses a boundary in ARCHITECTURE.md.
```

Your line number depends on where the agent put the function. If the agent called the AP system through `src/ap-client.ts` instead, the script rightly passes: that is the allowed route, so ask it again for a direct `fetch`.

**Step 5.** `.github/CODEOWNERS` gains `/ARCHITECTURE.md`, and `REVIEW.md` lists it in the high tier. `scripts/check-architecture.sh` was already owned through `scripts/check-*.sh`.

**What the check cannot catch.** A helper that wraps `fetch` or `httpx` under another name, a key read through a variable, or a date worked out some other way. It fails closed: a missing folder or a `grep` error is a failure, never a pass.

## The reference script, `scripts/check-architecture.sh`

```bash
#!/usr/bin/env bash
# Checks the rules in ARCHITECTURE.md that a search can check, in src/, scripts/
# and py/brightline_ap/, the TypeScript and Python files.
# Each rule names the only files allowed to do one thing; a match anywhere else fails.
# It cannot catch the same thing done under another name: a helper that wraps fetch,
# a key read through a variable, or a date worked out without the Date setters
# (or, in Python, without timedelta and weekday).
# Review still matters. It fails closed: a missing folder or a grep error is a failure.
set -uo pipefail
for d in src scripts py/brightline_ap; do
  if [ ! -d "$d" ]; then
    echo "Expected folder '$d' is missing. Run this from the top of the repository."
    exit 2
  fi
done
broken=0
# rule <number> <regex> <allowed file>...
rule() {
  local n=$1 pattern=$2; shift 2
  local hits code line file ok a
  hits=$(grep -rnE "$pattern" src scripts py/brightline_ap --include='*.ts' --include='*.py')
  code=$?
  if [ "$code" -gt 1 ]; then
    echo "The search for rule $n failed (grep exit $code), so nothing was checked."
    exit 2
  fi
  [ "$code" -eq 1 ] && return 0
  while IFS= read -r line; do
    file=${line%%:*}; ok=0
    for a in "$@"; do [ "$file" = "$a" ] && ok=1; done
    if [ "$ok" -eq 0 ]; then echo "rule $n: $line"; broken=1; fi
  done <<< "$hits"
}
rule 1 'fetch\(|httpx' src/ap-client.ts py/brightline_ap/api_client.py
rule 2 'AP_API_KEY' src/ap-client.ts py/brightline_ap/api_client.py scripts/ap-api.ts
rule 3 '(set|get)(UTC)?(Date|Day)\(|timedelta|\.weekday\(' src/due-date.ts py/brightline_ap/due_date.py
rule 4 'from "\.\./scripts/' __none__
rule 5 "(writeFile|appendFile|createWriteStream|write_text|write_bytes|open\(.*['\"][wax]b?['\"])" __none__
if [ "$broken" -ne 0 ]; then
  echo "A change crosses a boundary in ARCHITECTURE.md."
  exit 1
fi
echo "Every rule in ARCHITECTURE.md holds."
```

## The fourth job in `.github/workflows/ci.yml`

```yaml
  architecture:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - name: Every change stays inside ARCHITECTURE.md
        run: bash scripts/check-architecture.sh
```
