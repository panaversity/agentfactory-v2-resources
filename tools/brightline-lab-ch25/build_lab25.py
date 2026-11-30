"""Build Lab 25's starting folder and its reference end state.

    python3 -I build_lab25.py kit        <out brightline-ap>   # labs/brightline-lab-ch25/brightline-ap
    python3 -I build_lab25.py end-state  <out brightline-ap>   # tools/brightline-lab-ch25/end-state/brightline-ap
    python3 -I build_lab25.py check      <a brightline-ap>     # recompute every figure, change nothing

kit:        Lab 24's reference end state (tools/brightline-lab-ch24/end-state/brightline-ap, the files git
            tracks), with new/ laid over it, INV-8340's text and values made below, and the merges MERGED
            lists. Run sync_docs.py after it.
end-state:  the kit, with solution/ laid over it (the files a reader makes in Tasks 1 to 5), prompt version 2,
            INV-8340 as case 42, the threshold at 42 of 42, and the merges a reader's tasks make.
            If the folder exists, its installed packages (node_modules, .venv) are kept and the rest is rebuilt.
check:      INV-8340's figures, the golden set's counts and totals, the one-sentence diff of prompt version 2,
            and every scripted fixture's figures, against the folder given.

No model is called and no key is read. Nothing here is a recording. Every number a run must supply is left
blank, with TODO(run), and every fact the facts file leaves open is a proposal, marked TODO(editor).
The proposals are numbered Q1 to Q12 in NOTES.md.
"""
import csv
import importlib.util
import io
import json
import pathlib
import re
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
START = REPO / "tools/brightline-lab-ch24/end-state/brightline-ap"
KIT = REPO / "labs/brightline-lab-ch25/brightline-ap"

# Lab 24's builder: its tax rate (P3), its money format and its golden set are reused, never copied.
_spec = importlib.util.spec_from_file_location("build_lab24", REPO / "tools/brightline-lab-ch24/build_lab24.py")
lab24 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(lab24)
dollars = lab24.dollars

# ---------------------------------------------------------------------------------------------------------
# INV-8340. Everything below but the number, the vendor, its terms and the printed "Net 30 days" is a
# PROPOSAL (the facts file, O25.1): TODO(editor).
# ---------------------------------------------------------------------------------------------------------
NEW_INVOICE = "INV-8340"            # 25.2: fixed by the page and the spec
NEW_VENDOR = "V001"                 # 25.2: Midwest Packaging Co., Net 30
NEW_PRINTED_TERMS = "Net 30 days"   # 25.3, and 25.5's own example of the invoice's text
NEW_TERMS = "Net 30"                # 25.13: what the enforced schema returns, and Ana's label
NEW_DATE = "2027-04-16"             # Q1. The day Midwest sent it (25.1). No page gives the invoice's own date
NEW_TOTAL_CENTS = 266600            # Q1. No page gives an amount
NEW_PO = None                       # Q2. It names no purchase order, so data/purchase-orders.csv needs no new row
NEW_CASE = "x16"
RED_CASE, RED_INVOICE = "x14", "INV-8317"   # Lab 24's P4

V1_TOTAL_LINE = "- `amountCents`: the invoice's total, in whole cents."
V2_TOTAL_LINE = "- `amountCents`: the total, including tax, in whole cents."   # 25.8: "the total, including tax"

FIELDS = ["number", "vendorId", "invoiceDate", "terms", "poNumber", "subtotalCents", "taxCents", "amountCents"]


def read_csv(path):
    return list(csv.DictReader(io.StringIO(path.read_text(encoding="utf-8"))))


def new_invoice(root):
    """INV-8340's values and text, from the folder's own data/. Fails if a figure does not hold."""
    vendors = {r["vendor_id"]: r for r in read_csv(root / "data/vendors.csv")}
    invoices = {r["invoice_number"] for r in read_csv(root / "data/invoices.csv")}
    vendor = vendors[NEW_VENDOR]
    assert vendor["vendor_name"] == "Midwest Packaging Co." and vendor["terms"] == NEW_TERMS, vendor
    assert NEW_INVOICE not in invoices, "INV-8340 must be new: it is not a row of data/invoices.csv"
    subtotal, tax = lab24.split_tax(NEW_VENDOR, NEW_TOTAL_CENTS)
    assert subtotal + tax == NEW_TOTAL_CENTS and tax * 10000 == subtotal * lab24.TAX_RATE_BP, (subtotal, tax)
    y, m, d = (int(x) for x in NEW_DATE.split("-"))
    values = {"number": NEW_INVOICE, "vendorId": NEW_VENDOR, "invoiceDate": NEW_DATE, "terms": NEW_TERMS, "poNumber": NEW_PO,
              "subtotalCents": subtotal, "taxCents": tax, "amountCents": NEW_TOTAL_CENTS}
    row = lambda label, cents: f"{label:<38}{dollars(cents):>12}"
    rate = f"{lab24.TAX_RATE_BP / 100:g}%"
    # Q3. The new layout: mixed case, the number in the heading, the date day first, and the terms as the
    # vendor's own words. 25.5 shows its first three lines.
    text = "\n".join([
        vendor["vendor_name"], f"Invoice {NEW_INVOICE}", f"Terms: {NEW_PRINTED_TERMS}", "",
        f"Issued: {d} {lab24.MONTHS[m - 1]} {y}", "Bill to: Brightline Wholesale Supply, Accounts Payable",
        f"Vendor number: {NEW_VENDOR} (our number in your vendor list)", "Purchase order: none given", "",
        row("Goods and services, no purchase order given", subtotal), "",
        row("Net amount", subtotal), row(f"Sales tax ({rate})", tax), row("Balance due", NEW_TOTAL_CENTS), ""])
    return values, text


def new_invoice_readme(v):
    cell = lambda f: "(empty: the invoice names no purchase order)" if v[f] is None else f"`{v[f]}`"
    rows = "\n".join(f"| `{f}` | {cell(f)} |" for f in FIELDS)
    return f"""# A new invoice: {NEW_INVOICE}

Midwest Packaging Co. (V001, Net 30) sent `{NEW_INVOICE}.txt` on Friday, April 16, 2027, in a new layout.
This morning, Monday, April 19, 2027, the 7:10 run read it, and the check in code refused the answer.

These are Ana Morales's files. An agent never edits them.

| File | Holds |
| --- | --- |
| `{NEW_INVOICE}.txt` | The invoice's text, as the portal's code received it |
| this file | Ana's values for it, for you to type into the golden set in Lab 25, Task 3 |

## Ana's values

Add one case to `data/golden/cases.yaml`, an extraction that reads `{NEW_INVOICE}`, and one row to
`data/golden/labels.csv`, with these values. They are owned files: the agent shows you the change and
waits, and you type it.

| Field | Ana's value |
| --- | --- |
{rows}

The invoice prints its terms as "{NEW_PRINTED_TERMS}". Ana's value is `{NEW_TERMS}`, one of Brightline's five terms.
The subtotal is {dollars(v['subtotalCents'])}, the tax is {dollars(v['taxCents'])} and the total is {dollars(v['amountCents'])}.

## What is proposed, and not yet agreed

TODO(editor): the book's pages fix the invoice's number, its vendor, the vendor's terms and the printed
words "{NEW_PRINTED_TERMS}". Everything else here was drafted when the kit was built (the facts file, O25.1):

- The invoice's date, {NEW_DATE}, the day Midwest sent it.
- Its amounts. The tax is {lab24.TAX_RATE_BP / 100:g}% of the subtotal, the rate Lab 24's invoices use.
- That it names no purchase order. So `poNumber` is null, the value checks pass it, and no row is added to
  `data/purchase-orders.csv`.
- Its layout.
"""


# ---------------------------------------------------------------------------------------------------------
# Merges into Lab 24's files. verify-tags.sh checks that each still holds Lab 24's lines.
# ---------------------------------------------------------------------------------------------------------
MERGED = [".claude/settings.json", "AGENTS.md", "README.md", "opencode.jsonc", "package.json"]

AGENTS_SECTION = """
## The extraction's gates (Chapter 25)

- The golden set is still Ana Morales's. Never edit `data/golden/cases.yaml`, `data/golden/labels.csv` or `data/golden/threshold.yaml` in Lab 25, and never edit anything in `data/invoices/new/`. Show the change, and wait: the person types it.
- A prompt changes only as a new file with the next version in its name. Never edit a prompt version that already exists. One line of code names the version the extraction loads.
- One change at a time. When a change turns a green case red, undo it and propose a narrower one. Never add a second edit to fix the first.
- Ask before any call to a model API, and say how many requests it is first. Never write a new script that calls a model API without asking.
- Replay is the default. Never run a live step to finish a task that a replay can finish.
- Never save a response you wrote yourself in `tests/fixtures/`. A fixture there is a recorded response, or it says `"scripted": true` in its own first fields.
- Never repair an answer by guessing, and never fill a missing field with a default. An answer the code will not accept goes to `needs_review`, with its gate and its reason.
- The person predicts first, and you add one line a task to `ports/ch25.md`.
- Never print, read aloud, copy or open anything in `.secrets/`. Never read `../answer-key/`.
"""

README_SECTION = """
## Prompts and structured output (Chapter 25)

Lab 25 fixes the one case Lab 24 left red, with one change to one sentence and the whole suite behind it. Then it gives the reading of every extracted invoice to code: a schema the API holds, a check on each value, and three gates. Read the chapter's text in `docs/chapter-25/`, then `AGENTS.md`, then do Lab 25's setup step. Today in the lab is Monday, April 19, 2027.

At `lab25-start` this folder is the end of Lab 24, and it adds:

| Path | What |
| --- | --- |
| `data/invoices/new/` | INV-8340 from Midwest Packaging Co., in its new layout, and Ana's values for it. Owned files |
| `src/extract/due-date.ts`, `py/brightline_ap/extract/due_date.py` | The due-date code: the code your gates stand in front of. It raises on terms it does not know |
| `tests/fixtures/extract/` | This morning's answer for INV-8340, and the extraction's answers on your next two prompt versions. **Not recorded yet** |
| `tests/fixtures/revisions/broad-rewrite/` | Task 2's larger rewrite of the prompt, with its run. **Not recorded yet** |
| `tests/fixtures/output/` | Task 4's three fixtures. `refusal.json` is **scripted**, and says so. The other two are **not recorded yet** |
| `tests/fixtures/openai/extract/` | Task 5's fixtures. The decline and the cut answer are **scripted**, and say so. The 16 answers are **not recorded yet** |
| `ports/ch25.md` | Your record: one line a task |
| `docs/chapter-25/` | The chapter's overview and concepts 25.1 to 25.11, as text for your coding agents |

**No run is recorded yet.** No key was used to build this folder, here or in Lab 24. So the suite has nothing to replay: `npm run eval` stops and says so, and the setup step cannot yet show 40 of 41. Each place a recording goes has a `README.md` or a `note` that says what it will hold. Three fixtures were written by hand from the response shapes the two AI vendors document, because a decline cannot be asked for on demand: each says `"scripted": true`. No number that a run supplies is in any file.

**The extraction prompt** is `prompts/extract-invoice.v1.md`. You add `v2` in Task 1 and `v3` in Task 3, and `src/extract/extract-invoice.ts` names the version it loads, in one line.

The offline tests at `lab25-start`, none of which needs a key:

| Command | Passes |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:sdk`, `npm run typecheck:portal` | clean |
| `npm run test:eval` | 60 |
| `npm run test:hosted`, `npm run test:portal` | 32 and 54 |
| `npm run test:loop`, `npm run test:sdk` | 32 and 15 |
| `npm test`, `npm run test:auth`, `npm run test:promptfoo` | 4, 30 and 3 |
| `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py`, `npm run test:sdk:py` | 12, 7, 22 and 13 |
| `npm run check:py`, `npm run typecheck:py`, `npm run typecheck:sdk:py`, `npm run typecheck:hosted:py`, `npm run typecheck:eval:py` | 0 errors |

You write this lab's own tests in Tasks 1, 3 and 4. They then run with `npm run test:output` and `npm run test:output:py`.
"""

KIT_SCRIPTS = {
    "test:output": "vitest run --passWithNoTests tests/output-gates.spec.ts tests/extract-validate.spec.ts tests/extract-api-schema.spec.ts tests/extract-get-invoice.spec.ts",
    "test:output:py": "cd py && uv run --locked pytest -q tests/test_output.py",
}
NEW_DENY = "data/invoices/new/**"


def replace_once(text, old, new, where):
    assert text.count(old) == 1, f"{where}: expected one {old!r}, found {text.count(old)}"
    return text.replace(old, new)


def edit(root, rel, *pairs):
    p = root / rel
    t = p.read_text(encoding="utf-8")
    for old, new in pairs:
        t = replace_once(t, old, new, rel)
    p.write_text(t, encoding="utf-8")


def copy_tree(src, dst):
    for p in sorted(src.rglob("*")):
        if p.is_file() and p.name != ".DS_Store":
            target = dst / p.relative_to(src)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(p, target)


def copy_tracked(folder, out):
    """The files of a folder that git tracks, or would track: no installed package and no build output."""
    listed = subprocess.run(["git", "-C", str(REPO), "ls-files", "-z", "--cached", "--others", "--exclude-standard", str(folder.relative_to(REPO))],
                            check=True, capture_output=True).stdout.decode().split("\0")
    for rel in filter(None, listed):
        if (REPO / rel).is_file():
            target = out / pathlib.Path(rel).relative_to(folder.relative_to(REPO))
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(REPO / rel, target)


def append(root, rel, text):
    p = root / rel
    p.write_text(p.read_text(encoding="utf-8").rstrip("\n") + "\n" + text, encoding="utf-8")


def scripts(root, more):
    p = root / "package.json"
    pkg = json.loads(p.read_text(encoding="utf-8"))
    pkg["scripts"].update(more)
    p.write_text(json.dumps(pkg, indent=2) + "\n", encoding="utf-8")


def build_kit(out):
    assert not out.exists(), f"{out} exists: remove it first"
    copy_tracked(START, out)
    copy_tree(HERE / "new", out)
    values, text = new_invoice(out)
    (out / "data/invoices/new").mkdir(parents=True, exist_ok=True)
    (out / f"data/invoices/new/{NEW_INVOICE}.txt").write_text(text, encoding="utf-8")
    (out / "data/invoices/new/README.md").write_text(new_invoice_readme(values), encoding="utf-8")

    append(out, "AGENTS.md", AGENTS_SECTION)
    append(out, "README.md", README_SECTION)
    scripts(out, KIT_SCRIPTS)
    p = out / ".claude/settings.json"
    s = json.loads(p.read_text(encoding="utf-8"))
    deny = s["permissions"]["deny"]
    deny.insert(deny.index("Edit(data/golden/runs/**)") + 1, f"Edit({NEW_DENY})")
    p.write_text(json.dumps(s, indent=2) + "\n", encoding="utf-8")
    edit(out, "opencode.jsonc", ('    { "action": "edit", "resource": "data/golden/runs/**", "effect": "deny" },\n',
                                 '    { "action": "edit", "resource": "data/golden/runs/**", "effect": "deny" },\n'
                                 f'    {{ "action": "edit", "resource": "{NEW_DENY}", "effect": "deny" }},\n'))
    report(out)
    print("build_lab25: kit written. Now: sync_docs.py.")


# ---------------------------------------------------------------------------------------------------------
# The end state: what a reader's five tasks leave.
# ---------------------------------------------------------------------------------------------------------
END_SCRIPTS = {
    "test:output": "vitest run tests/output-gates.spec.ts tests/extract-validate.spec.ts tests/extract-api-schema.spec.ts tests/extract-get-invoice.spec.ts",
    "test:output:py": "cd py && uv run --locked pytest -q tests/test_output.py",
    "test:port": "vitest run tests/openai-extract.spec.ts",
    "schema:probe": "tsx scripts/schema-probe.ts",
}
END_AGENTS_LINE = "- The extraction prompt's newest version is `prompts/extract-invoice.v3.md`, and `src/extract/extract-invoice.ts` names it. `src/extract/gates.ts` is the only way an extracted invoice reaches the due-date code.\n"
INSTALLS = {"node_modules", ".venv", ".wrangler", "__pycache__", ".pytest_cache"}


def clear_keeping_installs(out):
    """Remove a built folder's files, and keep what an install put there, so a rebuild needs no second install."""
    for p in sorted(out.rglob("*"), reverse=True):
        if any(part in INSTALLS for part in p.relative_to(out).parts):
            continue
        if p.is_file() or p.is_symlink():
            p.unlink()
        elif p.is_dir() and not any(p.iterdir()):
            p.rmdir()


def golden_with_new_case(root, values):
    """Task 3, step 1: INV-8340 goes into the golden set as case 42, with Ana's label. Task 2, step 4: the
    threshold asks for every case, and names none."""
    p = root / "data/golden/cases.yaml"
    t = p.read_text(encoding="utf-8")
    assert f"  - id: x15\n" in t and NEW_CASE not in t
    document = f"data/golden/invoices/{NEW_INVOICE}.txt"
    t = t.rstrip("\n") + (
        "\n  # Case 42 (Lab 25, Task 3): the invoice the morning's check refused. TODO(editor): its date, its amounts,\n"
        "  # that it names no purchase order, and its mark of hard are proposals (the facts file, O25.1).\n"
        f"  - id: {NEW_CASE}\n    kind: extraction\n    difficulty: hard\n    invoice: {NEW_INVOICE}\n    document: {document}\n")
    p.write_text(t, encoding="utf-8")
    shutil.copyfile(root / f"data/invoices/new/{NEW_INVOICE}.txt", root / document)
    p = root / "data/golden/labels.csv"
    out = io.StringIO()
    w = csv.DictWriter(out, fieldnames=lab24.LABEL_COLUMNS, lineterminator="\n")
    w.writerow({"case": NEW_CASE, **{f: ("" if values[f] is None else values[f]) for f in FIELDS}})
    p.write_text(p.read_text(encoding="utf-8").rstrip("\n") + "\n" + out.getvalue(), encoding="utf-8")
    n = len(re.findall(r"^  - id: ", t, re.M))
    (root / "data/golden/threshold.yaml").write_text("\n".join([
        "# The suite's threshold (Chapter 24). An owned file: only Ana changes it.",
        "# The suite passes when at least `pass` of `of` cases pass the checks by code, and every case that fails",
        "# is named under `allowed_to_fail`. A case that is not named there fails the suite, whatever the count.",
        "#",
        "# Lab 25, Task 2: every case must pass, and no case is named as a known failure.",
        "# TODO(run): no recorded run has yet passed every case. Until one has, this file states the goal.",
        f"pass: {n}", f"of: {n}", "allowed_to_fail: []", ""]), encoding="utf-8")
    return n


def build_end_state(out):
    assert KIT.is_dir(), "build the kit first"
    if out.exists():
        clear_keeping_installs(out)
    copy_tracked(KIT, out)
    copy_tree(HERE / "solution", out)
    values, _ = new_invoice(out)

    # Task 1: prompt version 2 is version 1 with one sentence changed, and version 1 stays as it was.
    v1 = (out / "prompts/extract-invoice.v1.md").read_text(encoding="utf-8")
    (out / "prompts/extract-invoice.v2.md").write_text(replace_once(v1, V1_TOTAL_LINE, V2_TOTAL_LINE, "extract-invoice.v1.md"), encoding="utf-8")
    n = golden_with_new_case(out, values)
    assert n == 42

    edit(out, "AGENTS.md", ("## The extraction's gates (Chapter 25)\n\n", "## The extraction's gates (Chapter 25)\n\n" + END_AGENTS_LINE))
    append(out, "README.md", (HERE / "solution-readme-section.md").read_text(encoding="utf-8"))
    append(out, "docs/deploy.md", (HERE / "solution-deploy-section.md").read_text(encoding="utf-8"))
    scripts(out, END_SCRIPTS)
    code_patches(out)
    report(out)
    print("build_lab25: end state written")


PAGES_OLD_BLOCK_START = "/** The extraction step's results for one morning (Lab 24): how many invoices were read, and every one that"
PAGES_NEW_BLOCK = '''/** The extraction step's results for one morning (Lab 24), with the count by gate (Lab 25, Task 4): how many
 *  answers passed all three gates, and how many each gate stopped, with each stopped invoice's reason beside
 *  it for the AP expert. A row holds one gate, the first that stopped it, so every invoice is in exactly one
 *  line. A needs_review is never shown as done. */
function extractionBlock(rows: ExtractionRow[]): string {
  if (!rows.length) return "";
  const held = rows.filter((r) => r.status === "needs_review");
  const heading = `Invoices read before the triage, ${rows[0].ny_date}: ${rows.length} read, ${held.length} ${held.length === 1 ? "needs" : "need"} review by the AP expert${held.length ? ", not done" : ""}`;
  const line = (label: string, list: ExtractionRow[]) =>
    `<li>${asText(`${label}: ${list.length}`)}${list.length && label !== "Passed all three gates" ? `<ul>${list.map((r) => `<li>${asText(`${r.invoice_ref}: ${r.reason}`)}</li>`).join("")}</ul>` : ""}</li>`;
  const gates = ["stop reason", "schema", "values"];
  const other = held.filter((r) => !gates.includes(r.gate));
  return `<section><h3>${asText(heading)}</h3><ul>${line("Passed all three gates", rows.filter((r) => r.status === "ok"))}${
    gates.map((g) => line(`Stopped at the gate "${g}"`, held.filter((r) => r.gate === g))).join("")}${
    other.length ? line("Stopped before the gates (the call itself failed)", other) : ""}</ul></section>`;
}
'''


def code_patches(out):
    # The golden set now holds 16 extractions.
    edit(out, "src/eval/golden.ts",
         ("/** The counts the set must have. Task 6 added one question, so 25 became 26. */\nexport const EXPECTED = { question: 26, extraction: 15 } as const;",
          "/** The counts the set must have. Lab 24, Task 6 added one question, and Lab 25, Task 3 added INV-8340. */\nexport const EXPECTED = { question: 26, extraction: 16 } as const;"))
    edit(out, "py/brightline_ap/eval/golden.py",
         ('EXPECTED = {"question": 26, "extraction": 15}  # Task 6 added one question, so 25 became 26',
          'EXPECTED = {"question": 26, "extraction": 16}  # Lab 24, Task 6 added one question; Lab 25, Task 3 added INV-8340'))
    edit(out, "tests/eval-golden.spec.ts",
         ('it("loads whole: 26 questions and 15 extractions, each with Ana\'s label", () => {', 'it("loads whole: 26 questions and 16 extractions, each with Ana\'s label", () => {'),
         ('expect(g.threshold).toEqual({ pass: 40, of: 41, allowedToFail: ["x14"] });', "expect(g.threshold).toEqual({ pass: 42, of: 42, allowedToFail: [] });"),
         ('expect(parseGolden(cases, labels, { question: 25, extraction: 15 }).problems).toEqual(["Expected 25 question cases, found 26."]);',
          'expect(parseGolden(cases, labels, { question: 25, extraction: 16 }).problems).toEqual(["Expected 25 question cases, found 26."]);'))

    # The judge's call is a plain one, with no tool and no schema: it keeps the client type the step had in Lab 24.
    edit(out, "src/eval/judge.ts",
         ('import type { MessagesClient } from "../extract/extract-invoice.ts";', 'import type { TextMessagesClient } from "../extract/extract-invoice.ts";'),
         ("export async function judgeAnswer(client: MessagesClient,", "export async function judgeAnswer(client: TextMessagesClient,"))
    edit(out, "scripts/eval.ts",
         ('import { formatReport, loadAgreement, loadRun, NotRecorded, REPLAY_DIR, runSuite } from "../src/eval/run.ts";',
          'import { formatReport, loadAgreement, loadExtractChecks, loadRun, NotRecorded, REPLAY_DIR, runSuite } from "../src/eval/run.ts";'),
         ('loadRun(dir), loadAgreement(), !args.includes("--no-judge"));', 'loadRun(dir), loadAgreement(), !args.includes("--no-judge"), loadExtractChecks());'))
    # The portal: the morning job's extraction goes through the gates, and the page counts by gate.
    edit(out, "apps/portal/src/store.ts",
         ('export type ExtractionRow = { tenant_id: string; ny_date: string; invoice_ref: string; status: "ok" | "needs_review"; fields: string | null; reason: string; created_at: string };',
          '/** `gate` is the first gate that stopped the answer (Lab 25, Task 4): "stop reason", "schema" or "values". It is empty for an ok, and for a call that failed before any gate. */\n'
          'export type ExtractionRow = { tenant_id: string; ny_date: string; invoice_ref: string; status: "ok" | "needs_review"; gate: string; fields: string | null; reason: string; created_at: string };'),
         ('      q("INSERT OR IGNORE INTO invoice_extractions (tenant_id, ny_date, invoice_ref, status, fields, reason, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",\n'
          "        r.tenant_id, r.ny_date, r.invoice_ref, r.status, r.fields, r.reason, r.created_at).run(),",
          '      q("INSERT OR IGNORE INTO invoice_extractions (tenant_id, ny_date, invoice_ref, status, gate, fields, reason, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",\n'
          "        r.tenant_id, r.ny_date, r.invoice_ref, r.status, r.gate, r.fields, r.reason, r.created_at).run(),\n"
          "    /** Brightline's records for the value checks (Lab 25, Task 3): the vendor ids and purchase order numbers a company has. */\n"
          "    async knownRecords(tenant: string): Promise<{ vendorIds: Set<string>; poNumbers: Set<string> }> {\n"
          '      const rows = (await q("SELECT kind, record_id FROM known_records WHERE tenant_id = ?1", tenant).all<{ kind: string; record_id: string }>()).results;\n'
          '      return { vendorIds: new Set(rows.filter((r) => r.kind === "vendor").map((r) => r.record_id)), poNumbers: new Set(rows.filter((r) => r.kind === "purchase_order").map((r) => r.record_id)) };\n'
          "    },\n"
          "    addKnownRecord: (tenant: string, kind: \"vendor\" | \"purchase_order\", id: string) =>\n"
          '      q("INSERT OR IGNORE INTO known_records (tenant_id, kind, record_id) VALUES (?1, ?2, ?3)", tenant, kind, id).run(),'))
    p = out / "apps/portal/src/pages.ts"
    t = p.read_text(encoding="utf-8")
    start = t.index(PAGES_OLD_BLOCK_START)
    end = t.index("export function homePage(")
    p.write_text(t[:start] + PAGES_NEW_BLOCK + "\n" + t[end:], encoding="utf-8")
    edit(out, "apps/portal/src/index.ts",
         ('import extractPrompt from "../../../prompts/extract-invoice.v1.md";',
          'import extractPrompt from "../../../prompts/extract-invoice.v3.md";\nimport extractSchema from "../../../schemas/invoice-extraction.schema.json";'),
         ("runMorningExtraction({ client: messagesClient(env.ANTHROPIC_API_KEY), prompt: extractPrompt, model: env.EXTRACT_MODEL ?? \"\", db: dbOf(env), now: new Date() });",
          "runMorningExtraction({ client: messagesClient(env.ANTHROPIC_API_KEY), prompt: extractPrompt, schema: extractSchema, model: env.EXTRACT_MODEL ?? \"\", db: dbOf(env), now: new Date() });"),
         ("console.log(`extraction: ${s.read} invoices read, ${s.ok} ok, ${s.needsReview} need review`);",
          "console.log(`extraction: ${s.read} invoices read, ${s.ok} passed all three gates, ${s.needsReview} need review`);"))
    edit(out, "apps/portal/wrangler.jsonc",
         ("  // The extraction prompt is bundled as text (Lab 24, Task 2): src/index.ts imports prompts/extract-invoice.v1.md.\n",
          "  // The extraction prompt is bundled as text (Lab 24, Task 2): src/index.ts imports prompts/extract-invoice.v3.md,\n"
          "  // and the full schema as JSON (Lab 25, Task 3).\n"))
    for rel in ("apps/portal/tsconfig.json",):
        p = out / rel
        c = json.loads(p.read_text(encoding="utf-8"))
        c["compilerOptions"]["resolveJsonModule"] = True
        p.write_text(json.dumps(c, indent=2) + "\n", encoding="utf-8")
    # The port's files are type-checked with the rest.
    p = out / "tsconfig.json"
    c = json.loads(p.read_text(encoding="utf-8"))
    c["include"].append("ports/openai/extract")
    p.write_text(json.dumps(c, indent=2) + "\n", encoding="utf-8")
    edit(out, "py/pyproject.toml",
         ('"brightline_ap/extract/extract_invoice.py", "tests/test_eval.py"]',
          '"brightline_ap/extract/extract_invoice.py", "tests/test_eval.py", "brightline_ap/extract/json_schema.py", "brightline_ap/extract/api_schema.py", '
          '"brightline_ap/extract/validate.py", "brightline_ap/extract/get_invoice.py", "brightline_ap/extract/gates.py", "tests/test_output.py"]'),
         ("# The suite (Lab 24) is checked in standard mode: npm run typecheck:eval:py.\n",
          "# The suite (Lab 24) and the extraction's gates (Lab 25) are checked in standard mode: npm run typecheck:eval:py.\n"))
    edit(out, "py/pyrightconfig.eval.json", ('"tests/test_eval.py"]', '"tests/test_eval.py", "tests/test_output.py"]'))
    edit(out, ".github/workflows/eval.yml",
         ("      - run: npm run test:eval\n", "      - run: npm run test:eval\n      - name: The extraction's gates (Lab 25)\n        run: npm run test:output\n"),
         ("prompts/extract-invoice.v*.md src/sdk/config.json", "prompts/extract-invoice.v*.md schemas/invoice-extraction.schema.json src/sdk/config.json"))


# ---------------------------------------------------------------------------------------------------------
# The figures the keys quote, recomputed from the folder.
# ---------------------------------------------------------------------------------------------------------
def figures(root):
    values, text = new_invoice(root)
    labels = {r["case"]: r for r in read_csv(root / "data/golden/labels.csv")}
    red = labels[RED_CASE]
    assert red["number"] == RED_INVOICE and int(red["subtotalCents"]) + int(red["taxCents"]) == int(red["amountCents"])
    cases = (root / "data/golden/cases.yaml").read_text(encoding="utf-8")
    kinds = re.findall(r"^    kind: (\w+)$", cases, re.M)
    threshold = (root / "data/golden/threshold.yaml").read_text(encoding="utf-8")
    return {"values": values, "text": text, "red": {k: int(red[k]) for k in ("subtotalCents", "taxCents", "amountCents")},
            "questions": kinds.count("question"), "extractions": kinds.count("extraction"),
            "threshold": (int(re.search(r"^pass: (\d+)$", threshold, re.M).group(1)), int(re.search(r"^of: (\d+)$", threshold, re.M).group(1))),
            "allowed": re.findall(r"^  - case: (\w+)$", threshold, re.M), "end": NEW_CASE in labels}


def report(root):
    f = figures(root)
    v, red = f["values"], f["red"]
    print(f"{NEW_INVOICE}: subtotal {dollars(v['subtotalCents'])} + tax {dollars(v['taxCents'])} = {dollars(v['amountCents'])}, dated {v['invoiceDate']}, "
          f"terms printed \"{NEW_PRINTED_TERMS}\", label {v['terms']}, purchase order {v['poNumber'] or 'none'}")
    print(f"red case: {RED_CASE} {RED_INVOICE}: subtotal {dollars(red['subtotalCents'])} + tax {dollars(red['taxCents'])} = {dollars(red['amountCents'])}; "
          f"a total read as the subtotal is {red['subtotalCents']}, short by the tax, {red['taxCents']}")
    print(f"golden set: {f['questions'] + f['extractions']} cases, {f['questions']} questions and {f['extractions']} extractions; "
          f"threshold {f['threshold'][0]} of {f['threshold'][1]}, allowed to fail: {', '.join(f['allowed']) or 'none'}")
    return f


def check(root):
    """Recompute, and compare with what the folder holds. Returns the number of problems."""
    bad = []
    f = report(root)
    v = f["values"]
    if (root / f"data/invoices/new/{NEW_INVOICE}.txt").read_text(encoding="utf-8") != f["text"]:
        bad.append("data/invoices/new/INV-8340.txt differs from the builder's text")
    if (root / "data/invoices/new/README.md").read_text(encoding="utf-8") != new_invoice_readme(v):
        bad.append("data/invoices/new/README.md differs")
    if NEW_PRINTED_TERMS not in f["text"] or f"Terms: {NEW_TERMS}\n" in f["text"]:
        bad.append("the invoice must print its terms as Net 30 days")
    # The scripted cut answer of the OpenAI port carries INV-8340's values: they must be the builder's.
    cut = json.loads((root / "tests/fixtures/openai/extract/incomplete.json").read_text(encoding="utf-8"))
    if json.loads(cut["response"]["output"][-1]["content"][0]["text"]) != v:
        bad.append("tests/fixtures/openai/extract/incomplete.json does not hold INV-8340's values")
    # Every fixture says what it is. None is recorded, and only the three written by hand are scripted.
    scripted = set()
    for p in sorted((root / "tests/fixtures").rglob("*.json")):
        rel = p.relative_to(root).as_posix()
        data = json.loads(p.read_text(encoding="utf-8"))
        if not (rel.startswith("tests/fixtures/output/") or rel.startswith("tests/fixtures/extract/") or rel.startswith("tests/fixtures/openai/extract/") or rel.startswith("tests/fixtures/revisions/")):
            continue
        if data.get("recorded") is not False:
            bad.append(f"{rel} does not say recorded: false, and no run is recorded yet")
        if data.get("scripted"):
            scripted.add(rel)
            if "SCRIPTED, NOT RECORDED" not in data.get("note", ""):
                bad.append(f"{rel} is scripted and its note does not say so")
        elif data.get("response") is not None or data.get("reply") is not None:
            bad.append(f"{rel} holds a response, and is neither recorded nor scripted")
    if scripted != {"tests/fixtures/output/refusal.json", "tests/fixtures/openai/extract/refusal.json", "tests/fixtures/openai/extract/incomplete.json"}:
        bad.append(f"the scripted fixtures are not the three the plan allows: {sorted(scripted)}")
    refusal = json.loads((root / "tests/fixtures/output/refusal.json").read_text(encoding="utf-8"))["response"]
    if refusal["stop_reason"] != "refusal" or refusal["content"] != []:
        bad.append("refusal.json is not a decline with empty content")

    v1 = (root / "prompts/extract-invoice.v1.md").read_text(encoding="utf-8")
    if v1.count(V1_TOTAL_LINE) != 1:
        bad.append("prompts/extract-invoice.v1.md lost the line Task 1 changes")
    if f["end"]:
        v2 = (root / "prompts/extract-invoice.v2.md").read_text(encoding="utf-8")
        a, b = v1.split("\n"), v2.split("\n")
        changed = [(x, y) for x, y in zip(a, b) if x != y]
        if len(a) != len(b) or changed != [(V1_TOTAL_LINE, V2_TOTAL_LINE)]:
            bad.append("prompt version 2 is not version 1 with the one sentence changed")
        if "the total, including tax" not in v2:
            bad.append('prompt version 2 does not say "the total, including tax"')
        v3 = (root / "prompts/extract-invoice.v3.md").read_text(encoding="utf-8")
        if "JSON" in v3 or '"other"' not in v3 or "`null`" not in v3 or "the total, including tax" not in v3:
            bad.append("prompt version 3 must not ask for JSON, and must keep null, other and the total's sentence")
        if (f["questions"], f["extractions"], f["threshold"], f["allowed"]) != (26, 16, (42, 42), []):
            bad.append("the end state's golden set is not 26 questions and 16 extractions at 42 of 42, with none allowed to fail")
        labels = {r["case"]: r for r in read_csv(root / "data/golden/labels.csv")}
        row = labels[NEW_CASE]
        if {k: (row[k] or None) if k == "poNumber" else (int(row[k]) if k.endswith("Cents") else row[k]) for k in FIELDS} != v:
            bad.append("the label of x16 is not INV-8340's values")
        if (root / f"data/golden/invoices/{NEW_INVOICE}.txt").read_text(encoding="utf-8") != f["text"]:
            bad.append("data/golden/invoices/INV-8340.txt differs")
        schema = json.loads((root / "schemas/invoice-extraction.schema.json").read_text(encoding="utf-8"))
        if schema["required"] != FIELDS or schema["properties"]["terms"]["enum"] != ["Due on receipt", "Net 15", "Net 30", "Net 45", "Net 60", "other"]:
            bad.append("the full schema does not hold the eight fields, or the five terms and other")
        if schema["additionalProperties"] is not False or schema["properties"]["poNumber"]["type"] != ["string", "null"] or schema["properties"]["amountCents"].get("minimum") != 0:
            bad.append("the full schema must refuse other fields, keep poNumber nullable and keep 14.5's range")
        x = [r for r in labels.values() if r["case"].startswith("x")]
        if not all(int(r["subtotalCents"]) + int(r["taxCents"]) == int(r["amountCents"]) for r in x) or len(x) != 16:
            bad.append("an extraction label's subtotal and tax do not add up to its total")
    else:
        if (f["questions"], f["extractions"], f["threshold"], f["allowed"]) != (26, 15, (40, 41), [RED_CASE]):
            bad.append("the kit's golden set is not Lab 24's: 26 questions and 15 extractions at 40 of 41, with x14 allowed to fail")
        for rel in ("prompts/extract-invoice.v2.md", "schemas", "src/extract/validate.ts", "src/extract/gates.ts", "tests/output-gates.spec.ts", "ports/openai/extract"):
            if (root / rel).exists():
                bad.append(f"{rel} is a file the reader makes, and it is in the kit")
    for b in bad:
        print(f"PROBLEM: {b}")
    print(f"check: {'the end state' if f['end'] else 'the kit'}; {len(bad)} problem(s)")
    return len(bad)


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("kit", "end-state", "check"):
        sys.exit(__doc__)
    target = pathlib.Path(sys.argv[2]).resolve()
    if sys.argv[1] == "kit":
        build_kit(target)
    elif sys.argv[1] == "end-state":
        build_end_state(target)
    else:
        sys.exit(1 if check(target) else 0)
