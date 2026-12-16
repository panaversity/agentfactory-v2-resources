#!/usr/bin/env python3
"""check-labs.py: the release test for Labs 38, 39 and 40 (Chapters 38 to 40).

For each lab it runs the kit twice, in a fresh copy outside this repository:
  1. the starter, exactly as a learner unzips it (no answer-key/): the kit must fail,
     pass and skip exactly the counts below, so the tasks still have work in them;
  2. the starter with the answer key laid over it, the way the key's own README says:
     every test must pass, with the total below.
It also checks that no instructor-only folder is in the repository.

Usage (from the repository root):
  python3 tools/check-labs.py                 # all three labs, npm ci in each copy
  python3 tools/check-labs.py ch39            # one lab
  python3 tools/check-labs.py --node-modules /path/to/node_modules   # reuse an install (local runs)
  CHECK_LABS_KEEP=/some/dir python3 tools/check-labs.py ch40   # keep the copies and vitest logs to read a failure

Exit 0 when every count matches; 1 otherwise. When a lab changes on purpose, change its
counts here in the same commit, and say why in the commit message.
"""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# starter: (failed, passed, skipped); solution: passed (with 0 failed, 0 skipped)
LABS = {
    "ch38": {"starter": (7, 104, 3), "solution": 114},
    "ch39": {"starter": (6, 114, 0), "solution": 120},
    "ch40": {"starter": (4, 120, 2), "solution": 132},
}

def overlay(lab, d):
    """Lay the answer key over the starter, following answer-key/solution/README.md."""
    k = os.path.join(d, "answer-key", "solution")
    def cp(name, dst=None):
        src = os.path.join(k, name); dst = os.path.join(d, dst or name)
        if os.path.isdir(src): shutil.copytree(src, dst, dirs_exist_ok=True)
        else: os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy2(src, dst)
    if lab == "ch38":
        cp("src"); cp("migrations")
    elif lab == "ch39":
        cp("src"); cp("migrations"); cp("docs/benchmarks.example.md", "docs/benchmarks.md")
        os.remove(os.path.join(d, "src", "health.ts"))
    elif lab == "ch40":
        for n in ("src", "tests", "scripts", "migrations", "manifests", "docs", "cloudflare.config.ts", "package.json"):
            cp(n)
        rep = os.path.join(d, "answer-key", "replaced"); os.makedirs(rep, exist_ok=True)
        for f in ("src/recorded.ts", "src/fixtures.ts", "scripts/lookup.mjs"):
            shutil.move(os.path.join(d, f), rep)

def run_kit(d, label):
    """Run the kit once. Returns (counts, exit code, failed test names, log path); counts is None if vitest wrote no report."""
    out = os.path.join(d, f".kit-{label}.json")
    log = os.path.join(d, f".kit-{label}.log")
    if os.path.exists(out):
        os.remove(out)  # never read an earlier run's report as this one's
    with open(log, "w") as fh:
        rc = subprocess.run(["npx", "vitest", "run", "--reporter=json", "--outputFile=" + out],
                            cwd=d, stdout=fh, stderr=subprocess.STDOUT).returncode
    if not os.path.exists(out):
        return None, rc, [], log
    r = json.load(open(out))
    failed = [a["fullName"] for f in r["testResults"] for a in f["assertionResults"] if a["status"] == "failed"]
    counts = (r["numFailedTests"], r["numPassedTests"], r["numPendingTests"] + r.get("numTodoTests", 0))
    return counts, rc, failed, log

def report(ok, line, failed, log, show_names):
    print(("ok   " if ok else "FAIL ") + line)
    if not ok or show_names:
        for n in failed:
            print("       failed: " + n)
    if not ok:
        print("       log: " + log)
        with open(log) as fh:
            tail = fh.read().splitlines()[-15:]
        for t in tail:
            print("       | " + t)

def prepare(lab, tmp, node_modules):
    src = os.path.join(ROOT, "labs", "brightline-lab-" + lab)
    d = os.path.join(tmp, lab)
    shutil.copytree(src, d, ignore=shutil.ignore_patterns("node_modules", ".wrangler", ".cloudflare"))
    if node_modules:
        os.symlink(node_modules, os.path.join(d, "node_modules"))
    else:
        subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=d, check=True, stdout=subprocess.DEVNULL)
    return d

class _Keep:
    def __init__(self, path): self.path = os.path.abspath(path)
    def __enter__(self): os.makedirs(self.path, exist_ok=True); return self.path
    def __exit__(self, *a): return False

def main(argv):
    nm = None
    if "--node-modules" in argv:
        i = argv.index("--node-modules"); nm = os.path.abspath(argv[i + 1]); del argv[i:i + 2]
    labs = argv or list(LABS)
    unknown = [x for x in labs if x not in LABS]
    if unknown:
        print(f"unknown lab(s): {', '.join(unknown)}; known: {', '.join(LABS)}"); return 2
    ok = True
    for dirpath, dirnames, _ in os.walk(os.path.join(ROOT, "labs")):
        dirnames[:] = [x for x in dirnames if x != "node_modules"]
        if "instructor" in dirnames:
            print(f"FAIL instructor-only folder in the repository: {os.path.join(dirpath, 'instructor')}"); ok = False
    keep = os.environ.get("CHECK_LABS_KEEP")  # a folder to keep the copies and logs in, for a failure you want to read
    with (tempfile.TemporaryDirectory() if not keep else _Keep(keep)) as tmp:
        for lab in labs:
            want = LABS[lab]
            d = prepare(lab, tmp, nm)
            key = os.path.join(d, "answer-key")
            hold = os.path.join(tmp, lab + "-key")
            shutil.move(key, hold)                      # the starter as learners get it
            got, rc, failed, log = run_kit(d, "starter")
            good = got == want["starter"]
            report(good, f"{lab} starter: failed/passed/skipped {got}, expected {want['starter']}", failed, log, False)
            ok = ok and good
            shutil.move(hold, key)
            overlay(lab, d)
            got, rc, failed, log = run_kit(d, "solution")
            exp = (0, want["solution"], 0)
            good = got == exp and rc == 0           # every test passes, and vitest itself reports success
            report(good, f"{lab} solution: failed/passed/skipped {got}, expected {exp}, vitest exit {rc}", failed, log, False)
            ok = ok and good
    print("RESULT: " + ("PASS" if ok else "FAIL"))
    return 0 if ok else 1

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
