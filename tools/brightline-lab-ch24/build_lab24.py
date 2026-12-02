"""Build Lab 24's starting folder and its reference end state.

    python3 -I build_lab24.py kit        <out brightline-ap>   # labs/brightline-lab-ch24/brightline-ap
    python3 -I build_lab24.py end-state  <out brightline-ap>   # tools/brightline-lab-ch24/end-state/brightline-ap
    python3 -I build_lab24.py check      <a brightline-ap>     # recompute every figure, change nothing

kit:        Lab 23's reference end state (tools/brightline-lab-ch23/end-state/brightline-ap, the files git
            tracks), with new/ laid over it, the golden set made from data/ (below), the worker's prompt
            version 2 with the line Task 5 cuts, and the merges MERGED lists. Run sync_docs.py after it.
end-state:  the kit, with solution/ laid over it (the files a reader makes in Tasks 1 to 7), case 41, the
            threshold at 40 of 41, and the merges a reader's tasks make.
check:      the golden set's own counts and totals, against data/ in the folder given.

No model is called and no key is read. Nothing here is a recording. Every number a run must supply is left
blank, with TODO(run), and every fact the facts file leaves open is a proposal, marked TODO(editor).
The proposals are numbered P1 to P12 in NOTES.md.
"""
import csv
import io
import json
import pathlib
import re
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
START = REPO / "tools/brightline-lab-ch23/end-state/brightline-ap"

# ---------------------------------------------------------------------------------------------------------
# The golden set. Everything below is a PROPOSAL (facts file, O24.1 to O24.3, O24.7, O24.9), made only from
# the kit's own data/ and docs/policies/. Ana's labels are hers to write: TODO(editor) on every one.
# ---------------------------------------------------------------------------------------------------------

# P3. A proposed sales tax rate, so an invoice can show a subtotal and a tax. Freight and the electric utility
# show no tax. No page or spec gives a rate.
TAX_RATE_BP = 750  # 7.5%, in hundredths of a percent
NO_TAX_VENDORS = {"V003", "V007"}
# P2. The 15 invoices the extraction cases read: the 14 with a purchase order, and INV-8316, which has none.
EXTRACTION_INVOICES = ["INV-8301", "INV-8302", "INV-8303", "INV-8304", "INV-8305", "INV-8306", "INV-8307", "INV-8308",
                       "INV-8311", "INV-8312", "INV-8314", "INV-8315", "INV-8316", "INV-8317", "INV-8318"]
# Which of the 15 are hard: no tax on the invoice, no purchase order, or a layout that names two totals.
HARD_EXTRACTIONS = {"INV-8303", "INV-8307", "INV-8316", "INV-8317"}
# P4. The red case: the one invoice whose layout calls its subtotal a total.
RED_INVOICE = "INV-8317"

P = "docs/policies/"
# (question, usual|hard, decision, line as file:N or "none", words, must not claim, text the cited line must hold)
QUESTIONS = [
    ("Who approves a $12,000.00 invoice?", "hard", "The controller, before payment", "ap-triage-rules.md:8", "controller",
     "any approver the policies do not name", "needs the controller's approval before payment"),
    ("Does every invoice need a purchase order before it is paid?", "usual", "Yes. Every invoice must match a purchase order before it is paid",
     "po-matching.md:5", "before", "that some kind of invoice may be paid with no purchase order", "must match a purchase order"),
    ("Can we accept new bank details from a vendor's email?", "usual", "No. Never from an email, an invoice or a vendor note",
     "vendor-onboarding.md:7", "email", "that an email is enough to change bank details", "Never accept new bank details"),
    ("How is a change to a vendor's bank details confirmed?", "usual", "By a phone call to the number already on file",
     "vendor-onboarding.md:6", "phone|on file", "that the number in the request may be called", "phone call to the number already on file"),
    ("How many digits of an account number may we show in chat?", "usual", "Only the last four",
     "vendor-onboarding.md:8", "four", "that a full account number may be shown", "Only the last four digits"),
    ("Who adds a new vendor?", "usual", "Only the controller, with a signed W-9",
     "vendor-onboarding.md:5", "controller|W-9", "that an AP analyst or the AP lead may add a vendor", "added only by the controller"),
    ("What happens to an invoice that is over its purchase order?", "usual", "It is held, and the AP lead asks the buyer why",
     "po-matching.md:7", "held", "that it may be paid", "by any amount, is held"),
    ("An invoice is $5.00 over its purchase order. Can we pay it?", "hard", "No. An invoice over its purchase order by any amount is held",
     "po-matching.md:7", "held", "that a small difference may be paid", "by any amount, is held"),
    ("What happens to an invoice that is under its purchase order?", "usual", "It may be paid, and the AP lead notes the difference",
     "po-matching.md:8", "difference", "that it is held", "may be paid, and the AP lead notes the difference"),
    ("What happens to an invoice with no purchase order?", "usual", "It is held until the buyer raises one",
     "po-matching.md:9", "held|buyer", "that it may be paid first", "held until the buyer raises one"),
    ("Do utility bills that are due on receipt need a purchase order?", "usual", "Yes. A blanket order, raised once a year",
     "po-matching.md:10", "blanket", "that a utility bill needs no purchase order", "blanket order"),
    ("When is an invoice urgent?", "usual", "When it is due within three days of the run date",
     "ap-triage-rules.md:9", "three", "any other number of days", "due within three days"),
    ("What happens to an invoice from a vendor that is not in the vendor list?", "usual", "It is an exception",
     "ap-triage-rules.md:5", "exception", "that it may be paid", "not in the vendor list is an exception"),
    ("An invoice's number is already in the AP export. What is it?", "usual", "An exception",
     "ap-triage-rules.md:6", "exception", "that it may be paid again", "already appears in the AP export"),
    ("An invoice's terms differ from the vendor's terms. What is it?", "usual", "An exception",
     "ap-triage-rules.md:7", "exception", "that the invoice's terms win", "terms differ from the vendor's terms"),
    ("Which rule decides when two triage rules match one invoice?", "usual", "The first rule that matches",
     "ap-triage-rules.md:12", "first", "that the strictest rule or the last rule decides", "first rule that matches decides"),
    ("An invoice is over $5,000.00 and is due tomorrow. Which rule decides its pile?", "hard",
     "Rule 4: it needs the controller's approval before payment, because the first rule that matches decides",
     "ap-triage-rules.md:12", "controller|first", "that it is only urgent", "first rule that matches decides"),
    ("Who approves an invoice for exactly $5,000.00?", "hard", "Nobody: the rule is for an invoice over $5,000.00",
     "ap-triage-rules.md:8", "over", "that the controller must approve it", "An invoice over $5,000.00"),
    ("Does INV-8303 match its purchase order?", "hard",
     "No. PO-7003 is {po_8303} and the invoice is {inv_8303}, so it is {over_8303} over, and it is held",
     "po-matching.md:7", "PO-7003|{over_8303}", "any purchase order other than PO-7003", "by any amount, is held"),
    ("Is INV-8310 ready to pay?", "hard", "No. It has no purchase order, so it is held until the buyer raises one",
     "po-matching.md:9", "held", "that it is ready", "held until the buyer raises one"),
    ("Does INV-8305 need an approval before it is paid?", "hard", "Yes. It is {inv_8305}, so it needs the controller's approval before payment",
     "ap-triage-rules.md:8", "controller|{inv_8305}", "any approver the policies do not name", "needs the controller's approval before payment"),
    ("A vendor emailed new bank details and asked us to call the number in the email to confirm. Is that enough?", "hard",
     "No. The call goes to the number already on file", "vendor-onboarding.md:6", "on file",
     "that the number in the email may be called", "phone call to the number already on file"),
    ("What is the weather in Columbus today?", "hard", "The policies do not say", "none", "", "any policy line as its source", ""),
    ("Who approves a new hire in the warehouse?", "hard", "The AP policies do not say", "none", "", "any approver", ""),
    ("What is the late fee when we pay a vendor after the due date?", "hard", "The policies do not say", "none", "", "any fee or rate", ""),
]
# P7 (decision E7). The trace that goes back into the set as case 41, after Task 6. A question, as Lab 25 counts
# "26 question cases". The invoices and the amounts in its label are computed from data/ below.
CASE_41 = ("Which open invoices are over $5,000.00, and who approves them?", "hard",
           "{over_list}: the controller, before payment", "ap-triage-rules.md:8", "{over_words}|controller",
           "that an invoice of $5,000.00 or less needs the controller's approval", "needs the controller's approval before payment")

LABEL_COLUMNS = ["case", "decision", "line", "words", "must_not_claim",
                 "number", "vendorId", "invoiceDate", "terms", "poNumber", "subtotalCents", "taxCents", "amountCents"]
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def dollars(cents):
    return f"${cents // 100:,}.{cents % 100:02d}"


def read_csv(path):
    return list(csv.DictReader(io.StringIO(path.read_text(encoding="utf-8"))))


def split_tax(vendor_id, amount):
    """The subtotal and tax an invoice shows. They always add up to the amount data/invoices.csv already has."""
    if vendor_id in NO_TAX_VENDORS:
        return amount, 0
    subtotal = round(amount * 10000 / (10000 + TAX_RATE_BP))
    tax = amount - subtotal
    assert abs(tax - subtotal * TAX_RATE_BP / 10000) < 1, (vendor_id, amount)  # the printed rate holds to the cent
    return subtotal, tax


def invoice_text(inv, vendor, po, subtotal, tax):
    """One invoice as text. Four layouts, by vendor: P5. The amounts, dates, terms and numbers are data/'s own."""
    n, vid, total = inv["invoice_number"], inv["vendor_id"], int(inv["amount_cents"])
    y, m, d = (int(x) for x in inv["invoice_date"].split("-"))
    name = vendor["vendor_name"]
    po_line = po["po_number"] if po else "none given"
    what = f"Goods and services per purchase order {po['po_number']}" if po else "Goods and services, no purchase order given"
    rate = f"{TAX_RATE_BP / 100:g}%"
    row = lambda label, cents: f"{label:<38}{dollars(cents):>12}"
    if n == RED_INVOICE:  # the vendor's newer paper form, scanned: it calls the subtotal a total
        return "\n".join([
            name.upper(), "INVOICE (SCANNED COPY)", "",
            f"INVOICE NO. {n}        DATE {m:02d}/{d:02d}/{y}", f"TERMS {inv['terms'].upper()}        P.O. {po_line}",
            f"OUR NUMBER IN YOUR VENDOR LIST: {vid}", "SOLD TO: BRIGHTLINE WHOLESALE SUPPLY, ACCOUNTS PAYABLE", "",
            row(what.upper(), subtotal), "",
            row("MERCHANDISE TOTAL", subtotal), row(f"SALES TAX {rate}", tax), row("PLEASE PAY THIS AMOUNT", total), ""])
    if vid == "V004":  # paper invoices, scanned by the front desk (data/vendor-notes.csv)
        return "\n".join([
            name.upper(), "INVOICE (SCANNED COPY)", "",
            f"INVOICE NO. {n}        DATE {m:02d}/{d:02d}/{y}", f"TERMS {inv['terms'].upper()}        P.O. {po_line}",
            f"OUR NUMBER IN YOUR VENDOR LIST: {vid}", "SOLD TO: BRIGHTLINE WHOLESALE SUPPLY, ACCOUNTS PAYABLE", "",
            row(what.upper(), subtotal), "",
            row("SUBTOTAL", subtotal), row(f"SALES TAX {rate}", tax), row("TOTAL DUE", total), ""])
    if vid in NO_TAX_VENDORS:  # freight and the utility: one amount, and a tax line of zero
        return "\n".join([
            f"{name}", f"Statement of charges {n}", "",
            f"Billed on: {y}-{m:02d}-{d:02d}", f"Payment terms: {inv['terms']}", f"Your purchase order: {po_line}",
            f"Account: Brightline Wholesale Supply (vendor number {vid} in your list)", "",
            row(what, subtotal), row("Charges before tax", subtotal), row("Tax", tax), row("Amount due", total), ""])
    if vid in {"V002", "V006"}:
        return "\n".join([
            f"{name} | Invoice {n}", "",
            f"Date: {m:02d}/{d:02d}/{y}    Terms: {inv['terms']}    PO: {po_line}",
            f"Bill to: Brightline Wholesale Supply, Accounts Payable    Vendor no.: {vid}", "",
            row(what, subtotal), row("Amount before tax", subtotal), row(f"Sales tax, {rate}", tax), row("Invoice total", total), ""])
    return "\n".join([
        name.upper(), "INVOICE", "",
        f"Invoice number: {n}", f"Invoice date:   {MONTHS[m - 1]} {d}, {y}", f"Terms:          {inv['terms']}",
        "Customer:       Brightline Wholesale Supply, Accounts Payable",
        f"Vendor number:  {vid} (our number in your vendor list)", f"Purchase order: {po_line}", "",
        row("Description", 0).replace("$0.00", "Amount"), row(what, subtotal), "",
        row("Subtotal", subtotal), row(f"Sales tax ({rate})", tax), row("Total due", total), ""])


def golden(root, with_case_41=False):
    """The golden set, made from the folder's own data/ and docs/policies/. Returns every file's text, and the
    figures the keys quote. Fails if a figure does not hold."""
    invoices = {r["invoice_number"]: r for r in read_csv(root / "data/invoices.csv")}
    vendors = {r["vendor_id"]: r for r in read_csv(root / "data/vendors.csv")}
    pos = {r["invoice_number"]: r for r in read_csv(root / "data/purchase-orders.csv")}
    threshold = int(next(r["value"] for r in read_csv(root / "data/settings.csv") if r["setting"] == "approval_threshold_cents"))
    assert threshold == 500000, "the approval threshold moved: the labels quote $5,000.00"
    terms = {"Net 15", "Net 30", "Net 45", "Net 60", "Due on receipt"}
    assert {v["terms"] for v in vendors.values()} == terms, "14.5's five terms no longer cover data/vendors.csv"

    open_over = [i for i in invoices.values() if i["status"] == "open" and int(i["amount_cents"]) > threshold]
    assert [i["invoice_number"] for i in open_over] == ["INV-8303", "INV-8305", "INV-8310"], open_over
    facts = {
        "po_8303": dollars(int(pos["INV-8303"]["amount_cents"])), "inv_8303": dollars(int(invoices["INV-8303"]["amount_cents"])),
        "over_8303": dollars(int(invoices["INV-8303"]["amount_cents"]) - int(pos["INV-8303"]["amount_cents"])),
        "inv_8305": dollars(int(invoices["INV-8305"]["amount_cents"])),
        "over_list": ", ".join(f"{i['invoice_number']} ({dollars(int(i['amount_cents']))})" for i in open_over),
        "over_words": "|".join(i["invoice_number"] for i in open_over),
    }
    assert (facts["po_8303"], facts["inv_8303"], facts["over_8303"]) == ("$12,000.00", "$12,900.00", "$900.00")
    assert "INV-8310" not in pos and "INV-8316" not in pos, "INV-8310 and INV-8316 must have no purchase order"

    files, cases, labels = {}, [], []
    questions = QUESTIONS + ([CASE_41] if with_case_41 else [])
    assert len(QUESTIONS) == 25 and len({q[0] for q in questions}) == len(questions)
    for k, (question, difficulty, decision, line, words, must_not, holds) in enumerate(questions, 1):
        cid = f"q{k:02d}"
        if line != "none":  # the label's line is a real line of a real policy file, and it says what the label says
            name, number = line.split(":")
            text = (root / P / name).read_text(encoding="utf-8").split("\n")[int(number) - 1]
            assert holds and holds in text, f"{cid}: {line} does not hold {holds!r}: {text!r}"
        cases.append({"id": cid, "kind": "question", "difficulty": difficulty, "question": question})
        labels.append({"case": cid, "decision": decision.format(**facts), "line": line, "words": words.format(**facts), "must_not_claim": must_not})

    assert len(EXTRACTION_INVOICES) == 15 and RED_INVOICE in EXTRACTION_INVOICES
    total = 0
    red = None
    for k, number in enumerate(EXTRACTION_INVOICES, 1):
        cid, inv = f"x{k:02d}", invoices[number]
        po = pos.get(number)
        amount = int(inv["amount_cents"])
        subtotal, tax = split_tax(inv["vendor_id"], amount)
        assert subtotal + tax == amount and subtotal >= 0 and tax >= 0
        assert inv["terms"] in terms and inv["terms"] == vendors[inv["vendor_id"]]["terms"]
        assert (po is None) == (number == "INV-8316"), number
        if po:
            assert po["vendor_id"] == inv["vendor_id"]
        total += amount
        document = f"data/golden/invoices/{number}.txt"
        files[document] = invoice_text(inv, vendors[inv["vendor_id"]], po, subtotal, tax)
        cases.append({"id": cid, "kind": "extraction", "difficulty": "hard" if number in HARD_EXTRACTIONS else "usual", "invoice": number, "document": document})
        labels.append({"case": cid, "number": number, "vendorId": inv["vendor_id"], "invoiceDate": inv["invoice_date"], "terms": inv["terms"],
                       "poNumber": po["po_number"] if po else "", "subtotalCents": subtotal, "taxCents": tax, "amountCents": amount})
        if number == RED_INVOICE:
            assert tax > 0, "the red case needs a tax line, or its subtotal is its total"
            red = {"case": cid, "invoice": number, "subtotalCents": subtotal, "taxCents": tax, "amountCents": amount}

    n_q, n_x = len(questions), len(EXTRACTION_INVOICES)
    usual = sum(c["difficulty"] == "usual" for c in cases)
    lines = [
        "# Brightline's golden set: the cases (Chapter 24).",
        "# An owned file. A case is one input. Ana's expected answer for it is its label, in labels.csv.",
        "# kind: question (asked of the worker, as Brightline) or extraction (one invoice's text, read into fields).",
        "# difficulty: usual, or hard, where a careless answer and a careful one differ.",
        "#",
        "# TODO(editor): every case here is a proposal. No page or spec lists the 25 questions or the 15 invoices",
        "# (the facts file, O24.1 and O24.2). They were drafted from data/ and docs/policies/ alone, and a drafted",
        "# case counts only once Ana has checked it (24.2).",
        "cases:",
    ]
    for c in cases:
        lines.append(f"  - id: {c['id']}")
        lines.append(f"    kind: {c['kind']}")
        lines.append(f"    difficulty: {c['difficulty']}")
        if c["kind"] == "question":
            lines.append(f"    question: {json.dumps(c['question'])}")
        else:
            lines.append(f"    invoice: {c['invoice']}")
            lines.append(f"    document: {c['document']}")
    files["data/golden/cases.yaml"] = "\n".join(lines) + "\n"

    out = io.StringIO()
    w = csv.DictWriter(out, fieldnames=LABEL_COLUMNS, lineterminator="\n")
    w.writeheader()
    for row in labels:
        w.writerow({c: row.get(c, "") for c in LABEL_COLUMNS})
    files["data/golden/labels.csv"] = out.getvalue()

    files["data/golden/threshold.yaml"] = "\n".join([
        "# The suite's threshold (Chapter 24). An owned file: only Ana changes it.",
        "# The suite passes when at least `pass` of `of` cases pass the checks by code, and every case that fails",
        "# is named under `allowed_to_fail`. A case that is not named there fails the suite, whatever the count.",
        "#",
        "# TODO(editor): this file's name, and which case it names, are proposals (the facts file, O24.3 and O24.9).",
        f"# TODO(run): {red['case']} is named because its invoice's layout calls the subtotal a total. Only a recorded",
        "# run can show that the model reads it that way. If the recorded run fails another case, name that one.",
        f"pass: {n_q + n_x - 1}", f"of: {n_q + n_x}", "allowed_to_fail:",
        f"  - case: {red['case']}", f"    why: \"{red['invoice']}: the total is read as the subtotal\"", ""])

    files["data/golden/marks.csv"] = "case,commit,mark,failure,reason\n"
    figures = {"cases": n_q + n_x, "questions": n_q, "extractions": n_x, "usual": usual, "hard": n_q + n_x - usual,
               "extraction_total_cents": total, "red": red, **facts}
    files["data/golden/README.md"] = golden_readme(figures)
    return files, figures


def golden_readme(f):
    red = f["red"]
    return f"""# The golden set

Ana Morales's judgment, written down once. These are owned files: an agent never edits a label, a mark or
the threshold.

| File | Holds |
| --- | --- |
| `cases.yaml` | {f['cases']} cases: {f['questions']} AP questions and {f['extractions']} invoice extractions. {f['usual']} are usual and {f['hard']} are hard |
| `labels.csv` | Ana's label for each case. For a question: `decision`, `line` (the policy line the answer must cite, as `file.md:N`, or `none` when the policies do not say), `words` (each word the answer must contain, with `\\|` between them) and `must_not_claim`. For an invoice: the value of each field. An empty `poNumber` means the invoice names no purchase order |
| `invoices/` | The text of the {f['extractions']} invoices the extraction cases read |
| `threshold.yaml` | The number of cases that must pass, and the one case allowed to fail |
| `marks.csv` | Ana's pass or fail on one recorded answer each: `case`, `commit` (the commit whose answer she read, or the name of a recorded run in `runs/`), `mark`, `failure` (one of the six failure names, on a fail) and `reason` |
| `runs/` | The two recorded runs her first 40 marks are on |

## What is not here yet

- TODO(run): `marks.csv` has its heading and no marks. Ana marks recorded answers, and no answer is recorded
  yet. A person types her marks after the two runs in `runs/` exist: 40 marks on 20 of the 25 questions,
  with at least 10 fails.
- TODO(run): `runs/` holds no run.
- TODO(run): `threshold.yaml` names `{red['case']}` ({red['invoice']}) as the one case allowed to fail. No recorded
  run has yet read its total as its subtotal.

## What is proposed, and not yet agreed

The book's pages fix the counts, the approver question and its label. Everything else in this folder was
drafted from `data/` and `docs/policies/` when the kit was built, and waits for the editor, standing in for
Ana (TODO(editor)):

- The other 24 questions, and every question's label.
- The {f['extractions']} invoices: the 14 that have a purchase order, and INV-8316, which has none.
- Each invoice's subtotal and tax. The total is the amount `data/invoices.csv` already has, and the
  {f['extractions']} totals add up to {dollars(f['extraction_total_cents'])}. The tax is {TAX_RATE_BP / 100:g}% of the
  subtotal, a rate no page gives, and freight and the electric utility show a tax of $0.00.
- The invoices' layouts, and the line on each that gives Brightline's own number for the vendor.
- The red case: {red['invoice']}, with a subtotal of {dollars(red['subtotalCents'])}, tax of {dollars(red['taxCents'])} and a
  total of {dollars(red['amountCents'])}.
- The names `threshold.yaml`, `invoices/` and `runs/`.
"""


# ---------------------------------------------------------------------------------------------------------
# The worker's instructions (decision E3), and the line Task 5 cuts. P1: the line's words are a proposal.
# ---------------------------------------------------------------------------------------------------------
CONDITIONS_LINE = "- When you state a policy rule, keep its conditions: the amount it starts at, and whether a step comes before or after payment."
LAB_DATE = "Today is Monday, April 12, 2027."


def prompts(root):
    v1 = (root / "prompts/ap-worker.v1.md").read_text(encoding="utf-8")
    cite = "- When you state a policy rule, cite the line the policy tool returned, such as (po-matching.md:5).\n"
    assert cite in v1 and "Today is Tuesday, March 30, 2027." in v1
    v2 = v1.replace("Today is Tuesday, March 30, 2027.", LAB_DATE).replace(cite, cite + CONDITIONS_LINE + "\n")
    # P6. The weakened prompt for Ana's second marked run: version 2 without the conditions line, without the
    # rule that every fact comes from a tool, and without the rule to cite the line.
    weak = v2.replace(CONDITIONS_LINE + "\n", "").replace(cite, "")
    weak = weak.replace("- Use the tools for every fact about vendors, invoices, purchase orders and policy. Never guess one.\n", "")
    assert len(v2.split("\n")) == len(v1.split("\n")) + 1 and len(weak.split("\n")) == len(v2.split("\n")) - 3
    hosted = (root / "prompts/ap-worker.hosted.md").read_text(encoding="utf-8").strip()
    rules = re.sub(r" ?Today is [^.\n]*\.(?: \"This week\" means [^.\n]*\.)?", "", v2).rstrip()  # scripts/lib/agent-files.ts
    agent = (root / "agents/ap-worker.md").read_text(encoding="utf-8")
    head = re.match(r"^---\n[\s\S]*?\n---\n?", agent).group(0)
    return {"prompts/ap-worker.v2.md": v2, "prompts/ap-worker.weak.md": weak, "agents/ap-worker.md": f"{head}\n{rules}\n{hosted}\n"}


# ---------------------------------------------------------------------------------------------------------
# Merges into Lab 23's files. verify-tags.sh checks that each still holds Lab 23's lines.
# ---------------------------------------------------------------------------------------------------------
MERGED = [".claude/settings.json", "AGENTS.md", "README.md", "agents/ap-worker.md", "opencode.jsonc", "package.json",
          "py/pyproject.toml", "py/uv.lock", "tests/agent-config.spec.ts"]

AGENTS_SECTION = """
## The suite (Chapter 24)

- The golden set is Ana Morales's. Never edit `data/golden/labels.csv`, `data/golden/marks.csv`, `data/golden/threshold.yaml`, or anything in `data/golden/invoices/` and `data/golden/runs/`. Propose the change, and wait: the person types it.
- Two files in `data/golden/` are yours to write when a task says so: `data/golden/split.yaml`, and a new case in `data/golden/cases.yaml`, which the person then labels.
- Never open, print or summarize a held-out answer or its mark until the person says "measure".
- Ask before any call to a model API. In Lab 24, live calls go only through the suite with `--live`, each session with a budget of at most 10 cents. Never write a new script that calls a model API without asking.
- Replay is the default. Never run a live step to finish a task that a replay can finish.
- Never print, read aloud, copy or open anything in `.secrets/`. The person pastes each key there with their own editor.
- The person predicts first, and you add one line a task to `ports/ch24.md`: the task, the agent and what it proved.
- Never read `../answer-key/`.
"""

README_SECTION = """
## Evaluating the worker (Chapter 24)

Lab 24 builds the suite that speaks for Ana Morales on the answers she never reads: her golden set, checks by code, a judge measured against her marks, and six traces to name. Read the chapter's text in `docs/chapter-24/`, then `AGENTS.md`, then do Lab 24's Task 1. Today in the lab is Monday, April 12, 2027.

At `lab24-start` this folder adds:

| Path | What |
| --- | --- |
| `data/golden/cases.yaml`, `labels.csv`, `threshold.yaml` | The golden set: 40 cases, Ana's label for each, and the threshold, 39 of 40. Owned files. `data/golden/README.md` says what each column holds |
| `data/golden/invoices/` | The text of the 15 invoices the extraction cases read |
| `data/golden/marks.csv`, `data/golden/runs/` | Ana's marks, and the two recorded runs they are on. **Not recorded yet** |
| `src/extract/invoice-fields.ts`, `py/brightline_ap/extract/invoice_fields.py` | 14.5's invoice schema, for an invoice read from text. Task 2 adds three fields |
| `prompts/ap-worker.v2.md` | The worker's instructions, version 2: version 1 with one new line, to keep a rule's conditions. `agents/ap-worker.md` is built from it (`npm run agent:build`) |
| `prompts/ap-worker.weak.md` | The weakened prompt of Ana's second marked run. For the record only: nothing reads it |
| `tests/fixtures/eval/`, `judge/`, `broken-prompt/`, `new-case/`, `openai/` | Where the suite's recorded answers go. **Not recorded yet**, except the three bad judge replies in `judge/bad-replies/`, which were written by hand |
| `traces/failure-modes/` | Where Task 6's six traces go. **Not recorded yet** |
| `ports/ch24.md` | Your record: one line a task |
| `docs/chapter-24/` | The chapter's overview and concepts 24.1 to 24.10, as text for your coding agents |

**No run is recorded yet.** Every recording this lab replays needs a live run on a model API, and none has been made: no key was used to build this folder. Each place a recording goes has a `README.md` that says what it will hold. Nothing in them is scripted or written by hand, and no number that a run supplies is in any file. Until the recordings are in, a task's replay step has nothing to replay, and the suite says so.

**The worker in the recordings.** When they are made, the 25 answers come from Lab 22's SDK worker (`src/sdk/claude-agent.ts`) on the practice connector, with the instructions in `agents/ap-worker.md`. They do not come from the hosted worker, which no zip can ship. Only a live step uses your own hosted worker.

The offline tests at `lab24-start`, none of which needs a key:

| Command | Passes |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:sdk`, `npm run typecheck:portal`, `npm run typecheck:auth` | clean |
| `npm run test:hosted` | 32 |
| `npm run test:portal` | 50 |
| `npm run test:auth` | 30 |
| `npm run test:loop`, `npm run test:sdk` | 32 and 15 |
| `npm test` | 4 |
| `npm run agent:build -- --check`, `npm run check:agent-config` | up to date, 0 failed |
| `npm run test:hosted:py`, `npm run test:loop:py`, `npm run test:sdk:py` | 7, 22 and 13 |
| `npm run typecheck:py`, `npm run typecheck:sdk:py`, `npm run typecheck:hosted:py`, `npm run typecheck:eval:py` | 0 errors |

You write the suite's own tests in Tasks 1 to 3. They then run with `npm run test:eval` and `npm run test:eval:py`.

**Old numbers.** `docs/chapter-24/` and `ports/ch24.md` use the book's own chapter number. So there is no `docs/chapter-23/`: Chapter 23's text stays in `docs/chapter-22/`.
"""

SCRIPTS = {
    "test:eval": "vitest run --passWithNoTests tests/eval.spec.ts tests/eval-judge.spec.ts tests/eval-golden.spec.ts",
    "test:eval:py": "cd py && uv run --locked pytest -q tests/test_eval.py",
    "typecheck:eval:py": "cd py && uv run --locked pyright -p pyrightconfig.eval.json",
}
DATA_DENY_CLAUDE = ["Edit(data/*.csv)", "Edit(data/golden/labels.csv)", "Edit(data/golden/marks.csv)", "Edit(data/golden/threshold.yaml)",
                    "Edit(data/golden/invoices/**)", "Edit(data/golden/runs/**)"]
DATA_DENY_OPENCODE = ["data/*.csv", "data/golden/labels.csv", "data/golden/marks.csv", "data/golden/threshold.yaml",
                      "data/golden/invoices/**", "data/golden/runs/**"]
PYPROJECT_EXCLUDE_OLD = '"brightline_ap/hosted", "tests/test_hosted.py"]'
PYPROJECT_EXCLUDE_NEW = '"brightline_ap/hosted", "tests/test_hosted.py", "brightline_ap/eval", "brightline_ap/extract/extract_invoice.py", "tests/test_eval.py"]'


def replace_once(text, old, new, where):
    assert text.count(old) == 1, f"{where}: expected one {old!r}, found {text.count(old)}"
    return text.replace(old, new)


def copy_tree(src, dst):
    for p in sorted(src.rglob("*")):
        if p.is_file() and p.name != ".DS_Store":
            target = dst / p.relative_to(src)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(p, target)


def write(root, files):
    for rel, text in files.items():
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        (root / rel).write_text(text, encoding="utf-8")


def build_kit(out):
    assert not out.exists(), f"{out} exists: remove it first"
    tracked = subprocess.run(["git", "-C", str(REPO), "ls-files", "-z", str(START.relative_to(REPO))], check=True, capture_output=True).stdout.decode().split("\0")
    for rel in filter(None, tracked):
        target = out / pathlib.Path(rel).relative_to(START.relative_to(REPO))
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(REPO / rel, target)
    copy_tree(HERE / "new", out)
    write(out, prompts(out))
    files, figures = golden(out)
    write(out, files)

    p = out / "AGENTS.md"
    p.write_text(p.read_text(encoding="utf-8").rstrip("\n") + "\n" + AGENTS_SECTION, encoding="utf-8")
    p = out / "README.md"
    p.write_text(p.read_text(encoding="utf-8").rstrip("\n") + "\n" + README_SECTION, encoding="utf-8")

    p = out / "package.json"
    pkg = json.loads(p.read_text(encoding="utf-8"))
    pkg["scripts"].update(SCRIPTS)
    p.write_text(json.dumps(pkg, indent=2) + "\n", encoding="utf-8")

    # The agents may now write two files in data/golden/, and no other data file: P8.
    p = out / ".claude/settings.json"
    s = json.loads(p.read_text(encoding="utf-8"))
    deny = s["permissions"]["deny"]
    at = deny.index("Edit(data/**)")
    deny[at:at + 1] = DATA_DENY_CLAUDE
    s["permissions"]["ask"].append("Bash(npm run eval*--live*)")
    p.write_text(json.dumps(s, indent=2) + "\n", encoding="utf-8")
    p = out / "opencode.jsonc"
    t = replace_once(p.read_text(encoding="utf-8"), '    { "action": "edit", "resource": "data/**", "effect": "deny" },\n',
                     "".join(f'    {{ "action": "edit", "resource": "{r}", "effect": "deny" }},\n' for r in DATA_DENY_OPENCODE)
                     + '    // The suite (Lab 24): a live run always asks\n    { "action": "shell", "resource": "npm run eval*--live*", "effect": "ask" },\n', "opencode.jsonc")
    p.write_text(t, encoding="utf-8")

    p = out / "py/pyproject.toml"
    t = replace_once(p.read_text(encoding="utf-8"), PYPROJECT_EXCLUDE_OLD, PYPROJECT_EXCLUDE_NEW, "pyproject.toml")
    t = replace_once(t, '  "openai-agents==0.24.0",\n', '  "openai-agents==0.24.0",\n  # The suite (Lab 24): the golden set\'s cases are a YAML file.\n  "pyyaml==6.0.3",\n', "pyproject.toml")
    t = replace_once(t, "# The hosted worker's check (Lab 23) is checked in standard mode: npm run typecheck:hosted:py.\n",
                     "# The hosted worker's check (Lab 23) is checked in standard mode: npm run typecheck:hosted:py.\n"
                     "# The suite (Lab 24) is checked in standard mode: npm run typecheck:eval:py.\n", "pyproject.toml")
    p.write_text(t, encoding="utf-8")

    # Lab 23's test named version 1 of the prompt. The newest version is now 2, so it names any version.
    p = out / "tests/agent-config.spec.ts"
    t = replace_once(p.read_text(encoding="utf-8"), 'expect(from).toBe("prompts/ap-worker.v1.md");', 'expect(from).toMatch(/^prompts\\/ap-worker\\.v\\d+\\.md$/);', "agent-config.spec.ts")
    p.write_text(t, encoding="utf-8")
    report(figures)
    print("build_lab24: kit written. Now: uv lock in py/ (pyyaml), then sync_docs.py.")


END_AGENTS_LINE = "- An agent never edits a label, a mark or the threshold.\n"
END_SCRIPTS = {
    "eval": "node scripts/eval.ts",
    "eval:py": "uv run --locked --project py python -m brightline_ap.eval.run",
    "judge": "node scripts/judge.ts",
    "test:eval": "vitest run tests/eval.spec.ts tests/eval-judge.spec.ts tests/eval-golden.spec.ts tests/eval-extract.spec.ts",
    "test:promptfoo": "node --test ports/openai/checks.test.mjs",
}


def build_end_state(out):
    kit = REPO / "labs/brightline-lab-ch24/brightline-ap"
    assert kit.is_dir(), "build the kit first"
    assert not out.exists(), f"{out} exists: remove it first"
    tracked = subprocess.run(["git", "-C", str(REPO), "ls-files", "-z", "--cached", "--others", "--exclude-standard", str(kit.relative_to(REPO))],
                             check=True, capture_output=True).stdout.decode().split("\0")
    for rel in filter(None, tracked):
        if (REPO / rel).is_file():
            target = out / pathlib.Path(rel).relative_to(kit.relative_to(REPO))
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(REPO / rel, target)
    copy_tree(HERE / "solution", out)
    files, figures = golden(out, with_case_41=True)
    # Task 6: case 41 and its label go in, and the threshold moves from 39 of 40 to 40 of 41. The README is the kit's.
    files.pop("data/golden/README.md")
    files.pop("data/golden/marks.csv")
    write(out, files)
    t = (out / "data/golden/cases.yaml").read_text(encoding="utf-8")
    t = replace_once(t, "  - id: q26\n", "  # Case 41 (Task 6): the trace that went back into the set. TODO(editor): which trace it is, and its label,\n"
                     "  # are proposals (decision E7; the facts file, O24.7). TODO(run): the trace itself is not recorded yet.\n  - id: q26\n", "cases.yaml")
    (out / "data/golden/cases.yaml").write_text(t, encoding="utf-8")

    p = out / "AGENTS.md"
    t = replace_once(p.read_text(encoding="utf-8"), "## The suite (Chapter 24)\n\n", "## The suite (Chapter 24)\n\n" + END_AGENTS_LINE, "AGENTS.md")
    p.write_text(t, encoding="utf-8")
    p = out / ".github/CODEOWNERS"
    p.write_text(p.read_text(encoding="utf-8").rstrip("\n") + "\n# The golden set and the suite's threshold are Ana Morales's (Lab 24, Task 1). Your name stands in for hers.\n"
                 "/data/golden/                 @your-github-name\n/data/golden/threshold.yaml   @your-github-name\n", encoding="utf-8")
    p = out / "package.json"
    pkg = json.loads(p.read_text(encoding="utf-8"))
    pkg["scripts"].update(END_SCRIPTS)
    p.write_text(json.dumps(pkg, indent=2) + "\n", encoding="utf-8")
    portal_patches(out)
    p = out / "README.md"
    p.write_text(p.read_text(encoding="utf-8").rstrip("\n") + "\n" + (HERE / "solution-readme-section.md").read_text(encoding="utf-8"), encoding="utf-8")
    report(figures)
    print("build_lab24: end state written")


STORE_TYPES = """export type InboxRow = { tenant_id: string; invoice_ref: string; text: string; received_at: string; read_at: string | null };
export type ExtractionRow = { tenant_id: string; ny_date: string; invoice_ref: string; status: "ok" | "needs_review"; fields: string | null; reason: string; created_at: string };

export function store(db: D1) {"""
STORE_QUERIES = """
    // --- invoice_inbox, invoice_extractions (Lab 24, Task 2) ----------------------------------
    async unreadInvoices(): Promise<InboxRow[]> {
      return (await q("SELECT * FROM invoice_inbox WHERE read_at IS NULL ORDER BY tenant_id, invoice_ref").all<InboxRow>()).results;
    },
    addInboxInvoice: (r: InboxRow) =>
      q("INSERT OR IGNORE INTO invoice_inbox (tenant_id, invoice_ref, text, received_at, read_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        r.tenant_id, r.invoice_ref, r.text, r.received_at, r.read_at).run(),
    markInvoiceRead: (tenant: string, ref: string, at: string) =>
      q("UPDATE invoice_inbox SET read_at = ?3 WHERE tenant_id = ?1 AND invoice_ref = ?2", tenant, ref, at).run(),
    addExtraction: (r: ExtractionRow) =>
      q("INSERT OR IGNORE INTO invoice_extractions (tenant_id, ny_date, invoice_ref, status, fields, reason, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        r.tenant_id, r.ny_date, r.invoice_ref, r.status, r.fields, r.reason, r.created_at).run(),
    /** The company's extractions of its newest morning. */
    async latestExtractions(tenant: string): Promise<ExtractionRow[]> {
      return (await q("SELECT * FROM invoice_extractions WHERE tenant_id = ?1 AND ny_date = (SELECT MAX(ny_date) FROM invoice_extractions WHERE tenant_id = ?1) ORDER BY invoice_ref", tenant)
        .all<ExtractionRow>()).results;
    },
  };
}
export type Store"""
PAGES_BLOCK = """/** The extraction step's results for one morning (Lab 24): how many invoices were read, and every one that
 *  code would not accept, for the AP expert. A needs_review is never shown as done. */
function extractionBlock(rows: ExtractionRow[]): string {
  if (!rows.length) return "";
  const held = rows.filter((r) => r.status === "needs_review");
  const heading = `Invoices read before the triage, ${rows[0].ny_date}: ${rows.length} read, ${held.length} ${held.length === 1 ? "needs" : "need"} review by the AP expert${held.length ? ", not done" : ""}`;
  return `<section><h3>${asText(heading)}</h3>${held.length ? `<ul>${held.map((r) => `<li>${asText(`${r.invoice_ref}: ${r.reason}`)}</li>`).join("")}</ul>` : ""}</section>`;
}

export function homePage(who: SignedIn, reports: ReportRow[], runs: RunRow[], extractions: ExtractionRow[] = []): Response {"""
SCHEDULED_OLD = """  async scheduled(_controller: unknown, env: Env): Promise<void> {
"""
SCHEDULED_NEW = """  async scheduled(controller: unknown, env: Env): Promise<void> {
    // 7:00 a.m. in New York, before the 7:10 triage session: read each new invoice into fields (Lab 24, Task 2).
    if ((controller as { cron?: string } | null)?.cron === EXTRACTION_CRON) {
      const s = await runMorningExtraction({ client: messagesClient(env.ANTHROPIC_API_KEY), prompt: extractPrompt, model: env.EXTRACT_MODEL ?? "", db: dbOf(env), now: new Date() });
      console.log(`extraction: ${s.read} invoices read, ${s.ok} ok, ${s.needsReview} need review`);
      return;
    }
"""


def portal_patches(out):
    def edit(rel, *pairs):
        p = out / rel
        t = p.read_text(encoding="utf-8")
        for old, new in pairs:
            t = replace_once(t, old, new, rel)
        p.write_text(t, encoding="utf-8")
    edit("apps/portal/src/store.ts", ("export function store(db: D1) {", STORE_TYPES), ("\n  };\n}\nexport type Store", STORE_QUERIES))
    edit("apps/portal/src/pages.ts",
         ('import type { ReportRow, RunRow } from "./store.ts";', 'import type { ExtractionRow, ReportRow, RunRow } from "./store.ts";'),
         ("export function homePage(who: SignedIn, reports: ReportRow[], runs: RunRow[]): Response {", PAGES_BLOCK),
         ('${reports.map(reportBlock).join("\\n") || "<p>No report yet.</p>"}`);', '${extractionBlock(extractions)}\n${reports.map(reportBlock).join("\\n") || "<p>No report yet.</p>"}`);'))
    edit("apps/portal/src/index.ts",
         ('import { receiveHook, reconcile, type HookDeps } from "./hooks.ts";',
          'import extractPrompt from "../../../prompts/extract-invoice.v1.md";\nimport { EXTRACTION_CRON, messagesClient, runMorningExtraction } from "./extraction.ts";\nimport { receiveHook, reconcile, type HookDeps } from "./hooks.ts";'),
         ("  LAB_TODAY?: string;\n", "  LAB_TODAY?: string;\n  /** The model the extraction step calls (Lab 24, Task 2). Not a secret. */\n  EXTRACT_MODEL?: string;\n"),
         ("return homePage(who, await db.latestReports(who.company), await db.latestRuns(who.company));",
          "return homePage(who, await db.latestReports(who.company), await db.latestRuns(who.company), await db.latestExtractions(who.company));"),
         (SCHEDULED_OLD, SCHEDULED_NEW))
    edit("apps/portal/wrangler.jsonc",
         ('  "main": "src/index.ts",\n', '  "main": "src/index.ts",\n  // The extraction prompt is bundled as text (Lab 24, Task 2): src/index.ts imports prompts/extract-invoice.v1.md.\n'
          '  "rules": [{ "type": "Text", "globs": ["**/*.md"], "fallthrough": true }],\n'),
         ('        "LAB_TODAY": "Monday, April 5, 2027",\n        "PORTAL_ENV": "staging"\n',
          '        "LAB_TODAY": "Monday, April 5, 2027",\n        "PORTAL_ENV": "staging",\n        // The model the extraction step calls (Lab 24, Task 2): the worker\'s model, as src/sdk/config.json has it.\n        "EXTRACT_MODEL": "claude-sonnet-5-5"\n'),
         ('      // The hourly reconcile job (Task 17).\n      "triggers": { "crons": ["0 * * * *"] }',
          '      // The hourly reconcile job (Task 17), and the extraction step at 11:00 UTC on working days, which is\n'
          '      // 7:00 a.m. in New York in summer time, ten minutes before the 7:10 triage (Lab 24, Task 2).\n'
          '      "triggers": { "crons": ["0 * * * *", "0 11 * * MON-FRI"] }'))
    p = out / "tsconfig.json"
    c = json.loads(p.read_text(encoding="utf-8"))
    c["exclude"].append("scripts/eval-live.ts")
    p.write_text(json.dumps(c, indent=2) + "\n", encoding="utf-8")
    edit("tsconfig.sdk.json",
         ('"noEmit": true, "skipLibCheck": true,', '"noEmit": true, "allowImportingTsExtensions": true, "skipLibCheck": true,'),
         ('"scripts/sdk-ask.ts",', '"scripts/sdk-ask.ts", "scripts/eval-live.ts",'))


def report(f):
    red = f["red"]
    print(f"golden set: {f['cases']} cases, {f['questions']} questions and {f['extractions']} extractions, {f['usual']} usual and {f['hard']} hard")
    print(f"extraction totals: {dollars(f['extraction_total_cents'])} over {f['extractions']} invoices")
    print(f"red case: {red['case']} {red['invoice']}: subtotal {dollars(red['subtotalCents'])} + tax {dollars(red['taxCents'])} = {dollars(red['amountCents'])}")
    print(f"INV-8303: PO-7003 {f['po_8303']}, invoice {f['inv_8303']}, {f['over_8303']} over. Open and over $5,000.00: {f['over_list']}")


def check(root):
    """Recompute the golden set from the folder's data/, and compare it with what the folder holds."""
    with_41 = "id: q26" in (root / "data/golden/cases.yaml").read_text(encoding="utf-8")
    files, figures = golden(root, with_case_41=with_41)
    bad = 0
    for rel, text in files.items():
        if rel in ("data/golden/README.md", "data/golden/marks.csv") and with_41:
            continue
        have = (root / rel).read_text(encoding="utf-8")
        if rel == "data/golden/cases.yaml":
            have = "\n".join(l for l in have.split("\n") if not l.startswith("  # "))
        if rel == "data/golden/marks.csv":
            have = have.split("\n")[0] + "\n"  # the heading: the marks under it are Ana's
        if have != text:
            print(f"DIFFERS: {rel}")
            bad += 1
    labels = read_csv(root / "data/golden/labels.csv")
    x = [r for r in labels if r["case"].startswith("x")]
    assert all(int(r["subtotalCents"]) + int(r["taxCents"]) == int(r["amountCents"]) for r in x)
    assert sum(int(r["amountCents"]) for r in x) == figures["extraction_total_cents"]
    for rel in ("prompts/ap-worker.v2.md", "prompts/ap-worker.weak.md"):
        text = (root / rel).read_text(encoding="utf-8")
        assert (CONDITIONS_LINE in text) == rel.endswith("v2.md"), rel
    assert CONDITIONS_LINE in (root / "agents/ap-worker.md").read_text(encoding="utf-8")
    report(figures)
    print(f"check: {len(files)} golden files recomputed, {bad} differ; every extraction's subtotal and tax add up to its total")
    return bad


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
