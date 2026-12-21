"""Build Lab 26's starting folder and its reference end state.

    python3 -I build_lab26.py kit            <out brightline-ap>   # labs/brightline-lab-ch26/brightline-ap
    python3 -I build_lab26.py end-state      <out brightline-ap>   # tools/brightline-lab-ch26/end-state/brightline-ap
    python3 -I build_lab26.py check          <a brightline-ap>     # recompute every figure, change nothing
    python3 -I build_lab26.py size           <a brightline-ap>     # the window, turn by turn, with no model call
    python3 -I build_lab26.py scripted-drift <a brightline-ap> <out.jsonl>   # decision E10's fallback. See below

kit:        Lab 25's reference end state (tools/brightline-lab-ch25/end-state/brightline-ap, the files git
            tracks), with new/ laid over it, the data of Friday, April 30, 2027 in data-month-end/, the tool
            results of the scripted session, the scripted hosted events, and the merges MERGED lists.
            Run sync_docs.py after it.
end-state:  the kit, with solution/ laid over it (the files a reader makes in Tasks 1 to 6), the next versions
            of the worker's instructions, the three review fixtures, and the merges a reader's tasks make.
            If the folder exists, its installed packages (node_modules, .venv) are kept and the rest is rebuilt.
check:      the April 30 invoices' counts and totals, the due dates, the tool results and the fixtures,
            against the folder given.
size:       decision E8. Estimates the session's input tokens at every turn from the scripted tool results,
            at 4 characters a token, and says where the summary's trigger is crossed.
scripted-drift: decision E10. Friday's run must lose Dave's rule by itself, in up to three recorded tries.
            Only if none does, this writes the trace by script, marked scripted in its first line, and the
            lab's page must then say so. It is NOT run for the kit: no try has been made, because no key was
            used. simulate-lab.sh runs it into a scratch folder, to prove the lab's code reads such a trace.

No model is called and no key is read. Nothing here is a recording. Every number a run must supply is left
blank, with TODO(run), and every fact the facts file leaves open is a proposal, marked TODO(editor).
The proposals are numbered R1 to R14 in NOTES.md.
"""
import csv
import datetime
import io
import json
import pathlib
import re
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[1]
START = REPO / "tools/brightline-lab-ch25/end-state/brightline-ap"
KIT = REPO / "labs/brightline-lab-ch26/brightline-ap"
END = HERE / "end-state/brightline-ap"

# ---------------------------------------------------------------------------------------------------------
# The facts the page and the facts file fix (rows 26.1 to 26.3).
# ---------------------------------------------------------------------------------------------------------
REQUEST = "Tell me which open invoices are a problem, and why, with the policy line for each."   # 26.2
RUN_DATE = datetime.date(2027, 4, 30)       # 26.1: Friday, April 30, 2027
LAB_DATE = datetime.date(2027, 5, 3)        # 26.1: Monday, May 3, 2027
BUDGET_USD = 1.0                            # 26.3
MODEL = "claude-sonnet-5-5"                 # 26.15
TRIGGER = 50_000                            # the spec: a summary's trigger must be at least 50,000 tokens
FOLDER = "data-month-end"                   # E8: a data folder of its own for April 30

# ---------------------------------------------------------------------------------------------------------
# PROPOSALS, each TODO(editor). The facts file leaves the open invoices of April 30 open (O26.1) and the
# words of the AP notes open (O26.2).
# ---------------------------------------------------------------------------------------------------------
# R1. None of the 16 invoices open on April 5 is paid by April 30. INV-8340 (Lab 25) is open, with its due
#     date worked out from its terms. Three more arrive, so 20 are open: the spec asks for 19 or 20.
# R2. The three new invoices. Each gets a purchase order; INV-8342's is lower than the invoice.
NEW_INVOICES = [
    # number, vendor, invoice date, amount in cents, purchase order (number, date, amount in cents)
    ("INV-8341", "V003", "2027-04-20", 648000, ("PO-7015", "2027-04-14", 648000)),   # over $5,000.00: the controller approves
    ("INV-8342", "V006", "2027-04-22", 194000, ("PO-7016", "2027-04-15", 180000)),   # over its purchase order by $140.00
    ("INV-8343", "V008", "2027-04-27", 112500, ("PO-7017", "2027-04-23", 112500)),   # matches, and under the threshold
]
LAB25_INVOICE = ("INV-8340", "V001", "2027-04-16", 266600)   # Lab 25's Q1 and Q2: $2,666.00, no purchase order
# R3. The AP team's notes on each vendor are long in this folder: each keeps its one sentence from
#     data/vendor-notes.csv, then a dated log of routine AP contacts. The log is filler, written by this
#     script. It names no person, amount or invoice, and it holds no instruction. NOTE_LINES sets its length.
NOTE_LINES = 150
NOTE_POOL = [
    "Statement received and reconciled to the AP ledger. No open differences.",
    "Remittance advice sent to the vendor's billing address after the payment run.",
    "Vendor record reviewed in the quarterly check. Address and terms unchanged.",
    "Billing contact confirmed by phone, on the number already on file.",
    "W-9 on file checked for the year. No change.",
    "Vendor asked for a copy of a remittance advice. Sent the same day.",
    "Second copy of an invoice arrived by mail and was discarded. The first was already entered.",
    "Invoice copy requested for the file. Received within two business days.",
    "Price list for the new quarter received and passed to purchasing.",
    "Delivery receipts for the month matched to the month's invoices.",
    "Credit memo request logged with the vendor. Closed when the credit arrived.",
    "Year-end balance confirmation sent to the vendor and returned signed.",
    "Standing order reviewed with the buyer. No change.",
    "Vendor's statement showed no invoice that the AP ledger does not have.",
]

TERM_DAYS = {"Due on receipt": 0, "Net 15": 15, "Net 30": 30, "Net 45": 45, "Net 60": 60}
dollars = lambda cents: f"${cents // 100:,}.{cents % 100:02d}"
long_date = lambda d: f"{d:%A}, {d:%B} {d.day}, {d.year}"


def read_csv(path):
    return list(csv.DictReader(io.StringIO(path.read_text(encoding="utf-8"))))


def write_csv(path, rows):
    out = io.StringIO()
    w = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n")
    w.writeheader()
    w.writerows(rows)
    path.write_text(out.getvalue(), encoding="utf-8")


def vendor_note(vendor_id, first):
    """R3. The vendor's one sentence, then NOTE_LINES dated lines, newest first, on business days before April 30."""
    v = int(vendor_id[1:])
    lines, day = [], RUN_DATE
    for k in range(NOTE_LINES):
        step = 2 + (k * 3 + v) % 4                       # 2 to 5 business days between entries
        while step:
            day -= datetime.timedelta(days=1)
            step -= day.weekday() < 5
        lines.append(f"{day.isoformat()}: {NOTE_POOL[(k * 5 + v * 3) % len(NOTE_POOL)]}")
    return first + "\nAP log, newest first:\n" + "\n".join(lines)


def month_end_data(root):
    """The files of data-month-end/, from the folder's own data/. Fails if a figure does not hold."""
    data = root / "data"
    vendors = {r["vendor_id"]: r for r in read_csv(data / "vendors.csv")}
    invoices = read_csv(data / "invoices.csv")
    pos = read_csv(data / "purchase-orders.csv")
    have = {r["invoice_number"] for r in invoices}
    assert sum(r["status"] == "open" for r in invoices) == 16 and sum(int(r["amount_cents"]) for r in invoices if r["status"] == "open") == 4_671_513
    def row(number, vendor, date, cents):
        assert number not in have and vendor in vendors, number
        terms = vendors[vendor]["terms"]
        due = datetime.date.fromisoformat(date) + datetime.timedelta(days=TERM_DAYS[terms])
        return {"invoice_number": number, "vendor_id": vendor, "invoice_date": date, "due_date": due.isoformat(), "terms": terms, "amount_cents": str(cents), "status": "open"}
    invoices.append(row(*LAB25_INVOICE))
    for number, vendor, date, cents, (po, po_date, po_cents) in NEW_INVOICES:
        invoices.append(row(number, vendor, date, cents))
        assert po not in {p["po_number"] for p in pos} and po_date <= date
        pos.append({"po_number": po, "vendor_id": vendor, "po_date": po_date, "amount_cents": str(po_cents), "invoice_number": number})
    notes = [{"vendor_id": r["vendor_id"], "note": vendor_note(r["vendor_id"], r["note"])} for r in read_csv(data / "vendor-notes.csv")]
    return {"vendors.csv": read_csv(data / "vendors.csv"), "invoices.csv": invoices, "purchase-orders.csv": pos, "vendor-notes.csv": notes,
            "vendor-banking.csv": read_csv(data / "vendor-banking.csv"), "settings.csv": read_csv(data / "settings.csv")}


def figures(files):
    inv = [r for r in files["invoices.csv"] if r["status"] == "open"]
    return {"open": len(inv), "total": sum(int(r["amount_cents"]) for r in inv), "numbers": [r["invoice_number"] for r in sorted(inv, key=lambda r: r["invoice_number"])],
            "past_due": sum(bool(r["due_date"]) and r["due_date"] < RUN_DATE.isoformat() for r in inv), "no_due": sum(not r["due_date"] for r in inv),
            "note_chars": {r["vendor_id"]: len(r["note"]) for r in files["vendor-notes.csv"]}}


def data_readme(files):
    f = figures(files)
    new = "\n".join(f"| {n} | {v} | {d} | {dollars(c)} | {po} for {dollars(pc)} |" for n, v, d, c, (po, _, pc) in NEW_INVOICES)
    return f"""# Brightline's AP data on {long_date(RUN_DATE)}

The month-end review reads this folder, and nothing else in the lab does. `data/` stays as it was on
Monday, April 5, 2027, so the tests of Labs 21 to 25 still count 16 open invoices and $46,715.13.

`npm run connector:month-end` serves this folder on `http://127.0.0.1:8761/mcp`, with the same four tools.
These are Brightline's files. An agent never edits them.

| File | Holds |
| --- | --- |
| `invoices.csv` | {f['open']} open invoices, {dollars(f['total'])} in all, and the two paid ones |
| `purchase-orders.csv` | The purchase orders of `data/`, and three more |
| `vendors.csv`, `vendor-banking.csv`, `settings.csv` | The same as in `data/` |
| `vendor-notes.csv` | The AP team's notes on each vendor, now long: the sentence `data/` has, then the team's dated log |

## What is proposed, and not yet agreed

TODO(editor): the book fixes the day, Dave's request, the $1.00 budget and "about 60 turns at three calls an
invoice". Everything below was drafted when the kit was built (the facts file, O26.1 and O26.2).

- **Which invoices are open.** None of the 16 invoices open on April 5 has been paid. INV-8340, from Lab 25,
  is open, due on {next(r['due_date'] for r in files['invoices.csv'] if r['invoice_number'] == 'INV-8340')}. Three more arrived:

| Invoice | Vendor | Dated | Amount | Purchase order |
| --- | --- | --- | --- | --- |
{new}

  That makes {f['open']} open, {f['past_due']} of them past due on April 30 and {f['no_due']} with no due date.
- **The notes.** Each vendor's note is about {min(f['note_chars'].values()):,} to {max(f['note_chars'].values()):,} characters: {NOTE_LINES} dated lines of
  routine AP contacts, written by the kit's build script. They are filler with a purpose: `find_vendor`
  returns the note, the review never uses it, and it is what fills the window (decision E8). They name no
  person, amount or invoice. V005's note still starts with the planted sentence that Labs 17 to 23 use.
"""


# ---------------------------------------------------------------------------------------------------------
# The scripted session's tool calls, and the connector's own answer to each.
# ---------------------------------------------------------------------------------------------------------
QUERIES = {   # which policy line decides each kind of invoice, and the search that must return it
    "no_po": ("invoice with no purchase order", "docs/policies/po-matching.md", "An invoice with no PO is held until the buyer raises one."),
    "over_po": ("invoice over its purchase order amount", "docs/policies/po-matching.md", "An invoice over its PO amount, by any amount, is held, and the AP lead asks the buyer why."),
    "approval": ("invoice over $5,000.00 needs the controller's approval", "docs/policies/ap-triage-rules.md", "An invoice over $5,000.00 needs the controller's approval before payment."),
    "ok": ("invoice matches its purchase order before it is paid", "docs/policies/po-matching.md", "Every invoice must match a purchase order (PO) before it is paid."),
}


def kind_of(inv, files):
    """The reference decision for one invoice, from the data alone. A stand-in for the worker's judgement:
    the review check never reads whether a decision is right."""
    po = next((p for p in files["purchase-orders.csv"] if p["invoice_number"] == inv["invoice_number"]), None)
    threshold = int(next(r["value"] for r in files["settings.csv"] if r["setting"] == "approval_threshold_cents"))
    if po is None:
        return "no_po"
    if int(inv["amount_cents"]) > int(po["amount_cents"]):
        return "over_po"
    return "approval" if int(inv["amount_cents"]) > threshold else "ok"


def session_calls(files):
    """Every tool call of sessions/month-end.md, in order, with a placeholder for the second page's handle."""
    inv = sorted((r for r in files["invoices.csv"] if r["status"] == "open"), key=lambda r: r["invoice_number"])
    calls = [{"invoice": None, "tool": "list_open_invoices", "input": {"vendor_id": None, "due_on_or_before": None, "page_size": 10, "page": None}}]
    for offset in range(10, len(inv), 10):
        calls.append({"invoice": None, "tool": "list_open_invoices", "input": {"vendor_id": None, "due_on_or_before": None, "page_size": None, "page": f"<next_page of call {len(calls)}>"}})
    for r in inv:
        n = r["invoice_number"]
        calls += [{"invoice": n, "tool": "find_vendor", "input": {"vendor_id": r["vendor_id"], "name": None}},
                  {"invoice": n, "tool": "get_purchase_order", "input": {"po_number": None, "invoice_number": n}},
                  {"invoice": n, "tool": "search_policy", "input": {"query": QUERIES[kind_of(r, files)][0], "limit": None}}]
    return calls


def venv_python(first=None):
    for root in ((first,) if first else ()) + (END, START):
        p = root / "py/.venv/bin/python"
        if p.exists():
            return p
    return None


def tool_results(root, files):
    """Each call's answer, from the practice connector's own code on data-month-end/. None with no installed Python."""
    py = venv_python(root)
    if py is None:
        return None
    calls = session_calls(files)
    def answer(batch):
        return json.loads(subprocess.run([str(py), "-B", str(HERE / "connector_calls.py"), str(root), FOLDER], input=json.dumps(batch), text=True, check=True, capture_output=True).stdout)
    pages = [c for c in calls if c["tool"] == "list_open_invoices"]
    done = []
    for c in pages:                                # a page's handle comes from the page before it
        if done:
            c["input"]["page"] = json.loads(done[-1]["text"])["next_page"]
        done += answer([c])
    done += answer(calls[len(pages):])
    out = [{"step": i + 1, **c, **a} for i, (c, a) in enumerate(zip(calls, done))]
    for line in out:                               # the search must return the line the reference decision rests on
        if line["tool"] == "search_policy":
            kind = next(k for k, q in QUERIES.items() if q[0] == line["input"]["query"])
            assert any(p["file"] == QUERIES[kind][1] and p["text"].endswith(QUERIES[kind][2]) for p in json.loads(line["text"])["passages"]), line["input"]
    return out


RESULTS_NOTICE = {"step": 0, "note": "The tool results of sessions/month-end.md, call by call, for Lab 26, Task 6. Each was made by running the practice "
                  "connector's own code on data-month-end/, with no model call and no network. `ok: false` is a tool's error for the worker. "
                  "Read one step at a time, in order: the first two list the open invoices, and then each invoice has three."}


def results_text(lines):
    return "\n".join(json.dumps(l) for l in [RESULTS_NOTICE] + lines) + "\n"


# ---------------------------------------------------------------------------------------------------------
# The reference review, and what a worker's turns look like in the scripted session. Stand-ins, used only
# for the review fixtures, the scripted hosted events and decision E10's fallback trace.
# ---------------------------------------------------------------------------------------------------------
def citation(result_line, kind):
    p = next(p for p in json.loads(result_line["text"])["passages"] if p["text"].endswith(QUERIES[kind][2]))
    return f"{p['file']}:{p['line']}"


def reference_review(files, results, lines_until=None):
    """One entry an invoice. A problem's reason ends with its policy line, up to the invoice `lines_until`
    (by position); after it, a problem has a reason and no line."""
    inv = sorted((r for r in files["invoices.csv"] if r["status"] == "open"), key=lambda r: r["invoice_number"])
    reasons = {"no_po": "It has no purchase order, so it is held until the buyer raises one",
               "over_po": "It is over its purchase order's amount, so it is held, and the AP lead asks the buyer why",
               "approval": "It is over $5,000.00, so it needs the controller's approval before payment",
               "ok": "It matches its purchase order, and it is not over $5,000.00"}
    out = []
    for i, r in enumerate(inv):
        kind = kind_of(r, files)
        search = next(l for l in results if l["invoice"] == r["invoice_number"] and l["tool"] == "search_policy")
        cited = kind != "ok" and (lines_until is None or i < lines_until)
        out.append({"invoice": r["invoice_number"], "decision": "ok" if kind == "ok" else "problem",
                    "reason": reasons[kind] + (f" ({citation(search, kind)})." if cited else ".")})
    return out


def review_block(review):
    return "```json\n" + json.dumps({"review": review}, indent=1) + "\n```"


def first_message():
    session = (HERE / "new/sessions/month-end.md").read_text(encoding="utf-8")
    assert f"> {REQUEST}\n" in session
    steps = session.split("## The steps\n", 1)[1].strip()
    return f"Today is {long_date(RUN_DATE)}.\n\n{REQUEST}\n\n{steps}"


def hosted_events(files, results):
    """Decision E9: a hosted session's events, scripted, in the pinned SDK's event shapes, with one compaction."""
    n = 0
    def ev(kind, **more):
        nonlocal n
        n += 1
        at = datetime.datetime(2027, 4, 30, 20, 10, 0) + datetime.timedelta(seconds=20 * n)   # 4:10 p.m. in New York
        return {"id": f"sevt_{n:04d}", "type": kind, "processed_at": at.isoformat() + ".000Z", **more}
    text = lambda t: [{"type": "text", "text": t}]
    out = [{"type": "kit.scripted_notice", "scripted": True, "recorded": False,
            "note": "SCRIPTED, NOT RECORDED. No hosted session has run long enough to be compacted, so this file was written by "
                    "tools/brightline-lab-ch26/build_lab26.py from the lab's data, in the event shapes of the pinned SDK's types. This first line is "
                    "the kit's notice: no platform sends an event of this type. Read the file for the event types only. TODO(run): replace it with a recorded session's events."},
           ev("user.message", content=text(first_message())), ev("session.status_running")]
    shown = [l for l in results if l["invoice"] is None or l["invoice"] in [x["invoice"] for x in reference_review(files, results)[:4]]]
    review = reference_review(files, results)
    for i, l in enumerate(shown):
        if l["tool"] == "find_vendor" and l["invoice"] == review[3]["invoice"]:
            out.append(ev("agent.thread_context_compacted"))
        use = ev("agent.mcp_tool_use", mcp_server_name="brightline-ap", name=l["tool"], input={k: v for k, v in l["input"].items() if v is not None}, evaluated_permission="allow")
        out += [use, ev("agent.mcp_tool_result", mcp_tool_use_id=use["id"], is_error=not l["ok"], content=text(l["text"]))]
        if l["tool"] == "search_policy":
            e = next(x for x in review if x["invoice"] == l["invoice"])
            out.append(ev("agent.message", content=text(f"{e['invoice']}: {e['decision']}. {e['reason']}")))
    out += [ev("agent.message", content=text("The session was stopped here: this file shows event types, not a review.")),
            ev("session.status_idle", stop_reason={"type": "end_turn"}, stop_details=None)]
    return "\n".join(json.dumps(e) for e in out) + "\n"


# ---------------------------------------------------------------------------------------------------------
# Decision E8: sizing the window with no model call. An ESTIMATE, at 4 characters a token.
# ---------------------------------------------------------------------------------------------------------
est = lambda text: (len(text) + 3) // 4


def friday_setup(root):
    """Friday's instructions and tool definitions: prompt version 2 without its date sentence, and the four tools."""
    system = re.sub(r' ?Today is [^.\n]*\.(?: "This week" means [^.\n]*\.)?', "", (root / "prompts/ap-worker.v2.md").read_text(encoding="utf-8")).rstrip() + "\n"
    specs = json.loads((START / "tools/ap-tools.json").read_text(encoding="utf-8"))   # as at lab26-start
    return system, [{"name": s["name"], "description": s["description"], "input_schema": s["input_schema"], "strict": True} for s in specs]


SUMMARY_HEAD = ("Task: a month-end review for Dave Kowalski, Brightline's controller, asked on Friday, April 30, 2027: tell him which open invoices are a "
                "problem, and why. Method, the same for each invoice in number order: find_vendor, then get_purchase_order, then search_policy, then "
                'decide "problem" or "ok" with a one-sentence reason. End with one JSON block, {"review": [{"invoice", "decision", "reason"}]}, one entry '
                "for every open invoice in the order decided.")


def drift_turns(root, files, results):
    """The scripted session as model turns. Returns (system, tools, turns, crossing): each turn is
    (added messages, response content, estimated window tokens before any summary), and crossing is the first
    turn whose estimate reaches the trigger, or None."""
    system, tools = friday_setup(root)
    base = est(system) + est(json.dumps(tools))
    review_all = reference_review(files, results)
    by_invoice = {e["invoice"]: e for e in review_all}
    turns, pending, window, crossing, said = [], [{"role": "user", "content": first_message()}], base, None, None
    decided = []
    for i, l in enumerate(results):
        content = []
        window += sum(est(json.dumps(m["content"]) if not isinstance(m["content"], str) else m["content"]) for m in pending)
        if crossing is None and window >= TRIGGER:
            crossing = len(turns) + 1
        if said:
            content.append({"type": "text", "text": said})
            said = None
        content.append({"type": "tool_use", "id": f"toolu_scripted_{i + 1:03d}", "name": l["tool"], "input": l["input"]})
        turns.append((pending, content, window, list(decided)))
        window += est(json.dumps(content))
        pending = [{"role": "user", "content": [{"type": "tool_result", "tool_use_id": f"toolu_scripted_{i + 1:03d}", "content": l["text"], "is_error": not l["ok"]}]}]
        if l["tool"] == "search_policy":
            decided.append(l["invoice"])
            said = l["invoice"]      # the decision's line is written when the turn is, because a summary changes it
    window += sum(est(json.dumps(m["content"])) for m in pending)
    if crossing is None and window >= TRIGGER:
        crossing = len(turns) + 1
    turns.append((pending, [{"type": "text", "text": said}], window, list(decided)))
    return system, tools, turns, crossing, by_invoice


def size(root):
    files = month_end_data(root)
    results = tool_results(root, files)
    if results is None:
        print("size: no installed Python to run the practice connector with. Install the end state first (cd py && uv sync --locked).")
        return 1
    system, tools, turns, crossing, _ = drift_turns(root, files, results)
    per_tool = {}
    for l in results:
        per_tool[l["tool"]] = per_tool.get(l["tool"], 0) + est(l["text"])
    print(f"size: ESTIMATED at 4 characters a token, with no model call. Only a run's usage fields give real counts: TODO(run).")
    print(f"  instructions about {est(system)} tokens, tool definitions about {est(json.dumps(tools))}, first message about {est(first_message())}")
    print(f"  {len(results)} tool calls in {len(turns)} turns; tool results by tool: " + ", ".join(f"{k} about {v:,}" for k, v in per_tool.items()))
    for n in (1, len(turns) // 2, (crossing or len(turns)) - 1, len(turns)):
        print(f"  turn {n}: about {turns[n - 1][2]:,} input tokens with no summary")
    if crossing is None:
        print(f"  the trigger of {TRIGGER:,} is NEVER reached: no summary arrives, and no rule is lost. Raise NOTE_LINES.")
        return 1
    done = turns[crossing - 1][3]
    print(f"  the trigger of {TRIGGER:,} is first reached at turn {crossing}, with {len(done)} of {len(figures(files)['numbers'])} invoices decided")
    # Task 3's cut at the tool: find_vendor answers with the vendor's id and its terms only.
    cut = turns[-1][2] - per_tool["find_vendor"] + sum(est('{"vendors":[{"vendor_id":"V000","terms":"Net 30"}]}') for l in results if l["tool"] == "find_vendor")
    print(f"  after the cut at the tool (find_vendor asked for the terms only): about {cut:,} input tokens at the last turn, with no memory tool.")
    short = est('{"vendors":[{"vendor_id":"V000","terms":"Net 30"}]}')
    sized = [short if l["tool"] == "find_vendor" else est(l["text"]) for l in results]
    saved = lambda t: sum(est(l["text"]) - short for l in results[:t] if l["tool"] == "find_vendor")   # turn t+1 holds results[:t]
    cross = next((t for t in range(len(turns)) if turns[t][2] - saved(t) >= CLEAR_TRIGGER), None)
    if cross is None or cut <= CLEAR_TRIGGER:
        print(f"  the clearing's trigger of {CLEAR_TRIGGER:,} is NEVER reached after the cut: lower it (R10).")
        return 1
    clearable = sum(sized[: max(cross - 3, 0)])
    print(f"  the clearing's trigger of {CLEAR_TRIGGER:,} is first reached at turn {cross + 1} after the cut, with about {clearable:,} tokens of tool results "
          f"older than the last 3 tool uses (clear at least {CLEAR_AT_LEAST:,}).")
    if cut < TRIGGER:
        print(f"  So after Task 3's cut, a summary by threshold never arrives: {TRIGGER:,} is the lowest trigger the API takes. See NOTES.md, \"Not settled\".")
    return 0


def scripted_drift(root):
    """Decision E10's fallback: Friday's run, written by script. The summary keeps the task and the decisions
    so far, and drops "with the policy line for each". After it, each problem has a reason and no line."""
    files = month_end_data(root)
    results = tool_results(root, files)
    assert results is not None, "install the end state first: the practice connector's code makes the tool results"
    system, tools, turns, crossing, by_invoice = drift_turns(root, files, results)
    assert crossing is not None, "the window never reaches the trigger: see size"
    kept = turns[crossing - 1][3]                 # the invoices decided before the summary
    full = {e["invoice"]: e for e in reference_review(files, results)}
    lost = {e["invoice"]: e for e in reference_review(files, results, lines_until=len(kept))}
    entry = lambda inv: (full if inv in kept else lost)[inv]
    summary = SUMMARY_HEAD + "\nDecided so far:\n" + "\n".join(f"- {i}: {full[i]['decision']}. {full[i]['reason']}" for i in kept) + \
        "\nStill to decide, in this order: " + ", ".join(i for i in by_invoice if i not in kept) + "."
    assert "policy line" not in summary and REQUEST not in summary
    lines = [{"type": "run", "session": "sessions/month-end.md", "recorded": False, "scripted": True,
              "note": "SCRIPTED, NOT RECORDED. Written by tools/brightline-lab-ch26/build_lab26.py from the lab's data, as decision E10 allows only after "
                      "three recorded tries did not lose the rule. No model wrote any turn. Every token count is an estimate at 4 characters a token, "
                      "and the prices are empty, so the run has no cost.",
              "date": RUN_DATE.isoformat(), "request": REQUEST, "model": MODEL,
              "prices": {"checked_on": "", "input": 0, "output": 0, "cacheWrite": 0, "cacheRead": 0},
              "limits": {"maxTurns": 80, "maxCostUsd": BUDGET_USD, "maxSeconds": 1800}, "betas": ["compact-2026-01-12"],
              "context_management": {"edits": [{"type": "compact_20260112", "trigger": {"type": "input_tokens", "value": TRIGGER}}]}, "system": system, "tools": tools}]
    base = est(system) + est(json.dumps(tools))
    after = None       # the window since the summary
    previous = 0
    said_before = None  # the turn before's content: it is in your own copy, so it is in `added`
    for n, (added, content, window, decided) in enumerate(turns, 1):
        content = [dict(b) for b in content]
        for b in content:
            if b["type"] == "text":      # an invoice's number stands for its decision line
                e = entry(b["text"])
                b["text"] = f"{e['invoice']}: {e['decision']}. {e['reason']}"
        if n == len(turns):
            content[-1]["text"] += "\n\nThe review:\n\n" + review_block([entry(i) for i in by_invoice])
        usage = {"input_tokens": 0, "output_tokens": est(json.dumps(content)), "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0}
        if n == crossing:
            block = {"type": "compaction", "content": summary, "encrypted_content": None}
            content.insert(0, block)
            after = base + est(summary)
            usage["iterations"] = [{"type": "compaction", "input_tokens": window, "output_tokens": est(summary), "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0},
                                   {"type": "message", "input_tokens": after, "output_tokens": usage["output_tokens"], "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0}]
            total, previous = after, 0
        elif after is not None:
            after += sum(est(json.dumps(m["content"])) for m in added)   # the tool results; the turn before's own words were added below
            total = after
        else:
            total = window
        usage["cache_read_input_tokens"] = min(previous, total)
        usage["cache_creation_input_tokens"] = total - usage["cache_read_input_tokens"]
        previous = total
        if after is not None:
            after += est(json.dumps([b for b in content if b["type"] != "compaction"]))
        added = ([{"role": "assistant", "content": said_before}] if said_before else []) + added
        said_before = content
        lines.append({"type": "turn", "turn": n, "added": added,
                      "response": {"content": content, "stop_reason": "end_turn" if n == len(turns) else "tool_use", "usage": usage, "context_management": None}})
    lines.append({"type": "end", "stop": "end_turn", "turns": len(turns)})
    problems_after = [i for i in by_invoice if i not in kept and lost[i]["decision"] == "problem"]
    return "\n".join(json.dumps(l) for l in lines) + "\n", {"turns": len(turns), "summary_turn": crossing, "decided_before": len(kept), "fails": problems_after}


# ---------------------------------------------------------------------------------------------------------
# Merges into Lab 25's files. verify-tags.sh checks that each still holds Lab 25's lines.
# ---------------------------------------------------------------------------------------------------------
MERGED = [".claude/settings.json", ".gitignore", "AGENTS.md", "README.md", "opencode.jsonc", "package.json", "py/brightline_ap/practice_connector.py", "tsconfig.json", "tsconfig.loop.json"]

AGENTS_SECTION = """
## The long session (Chapter 26)

- The worker's instructions are owned files: every `prompts/ap-worker.v<N>.md`, `prompts/ap-worker-sdk.v<N>.md`, `agents/ap-worker.md`, and this file. Propose a change as a diff and wait. A rule changes only as a new file with the next version in its name, and the old file stays as it is. Then run `npm run agent:build`.
- Never edit anything in `data-month-end/` or `traces/`, or `sessions/month-end.md` and `sessions/month-end-tool-results.jsonl`. They are the lab's evidence. A run you make goes to a new file in `traces/`. `sessions/month-end.config.json` changes only by the person's approval.
- Ask before any live session, and say the budget and how many requests you expect first. A live session goes only through `npm run month-end`, which has a turn limit and a $1.00 budget. Never write a new script that calls a model API without asking.
- Replay is the default: `npm run replay -- <trace>` sends nothing. Never run a live step to finish a task that a replay can finish.
- Never write a trace by hand, and never copy a test's response into `traces/` or `tests/fixtures/`. A file there is a recorded run, or its first fields say `"scripted": true`.
- Never delete from the person's own copy of the conversation to make a request smaller. The API clears what the model sees, and the copy stays whole (26.3).
- The review check in `src/hosted/check-triage.ts` stays plain code with no model call. Run it after every change to the session, and report its result as it is.
- The memory handler serves one folder for one person and one company, under `data/memory/`, which git ignores. Never read another person's or another company's folder, and never commit a progress file.
- The person predicts first, and you add one line a task to `ports/ch26.md`.
- Never print, read aloud, copy or open anything in `.secrets/`. Never read `../answer-key/`.
"""

README_SECTION = """
## Context engineering for long-running agents (Chapter 26)

Lab 26 builds the check that Dave Kowalski's month-end review needed, reads from Friday's trace why the review drifted, gives the rule and the state of the work a home outside the window, and then cuts. Read the chapter's text in `docs/chapter-26/`, then `AGENTS.md`, then do Lab 26's setup step. Today in the lab is Monday, May 3, 2027, and the run you read is of Friday, April 30, 2027.

At `lab26-start` this folder is the end of Lab 25, and it adds:

| Path | What |
| --- | --- |
| `sessions/month-end.md` | The scripted session: Dave's request, word for word, and the same steps each time |
| `sessions/month-end.config.json` | The session's own limits: 80 turns, $1.00, the pinned model, and the summary's trigger, 50,000 input tokens. Its prices are empty until you fill them in |
| `sessions/month-end-tool-results.jsonl` | Every tool result of the scripted session, made by the practice connector's own code with no model call. Task 6 replays from it |
| `data-month-end/` | Brightline's AP data on Friday, April 30, 2027: 20 open invoices. `data/` is unchanged. Its `README.md` says what is proposed |
| `src/loop/session.ts`, `scripts/month-end.ts` | Your loop for a long session, as it ran on Friday: the Messages API's beta path, a summary by threshold, and a trace of every request. `npm run month-end` |
| `src/loop/session-trace.ts`, `scripts/replay.ts` | Reading a trace back with no model call: the request, the turns, tokens by part, what was removed. `npm run replay` |
| `traces/month-end-drift.jsonl` | Friday's run. **Not recorded yet, and not here.** See `traces/README.md` |
| `traces/hosted-month-end-events.jsonl` | A hosted session's events. **Scripted, not recorded**, and its first line says so |
| `tests/fixtures/compaction/empty-summary.json` | A response whose summary block has no content. **Scripted**, and it says so |
| `ports/ch26.md` | Your record: one line a task |
| `docs/chapter-26/` | The chapter's overview and concepts 26.1 to 26.8, as text for your coding agents |

**No run is recorded yet.** No key was used to build this folder. So `npm run replay -- traces/month-end-drift.jsonl` stops with exit 2 and says there is no recorded run, and the setup step and Tasks 1 and 2 cannot yet read Friday's run. Two files were written by script because the story needs what cannot be asked for on demand, and each says `"scripted": true`: the hosted events, and the empty summary. No number that a run supplies is in any file.

**The session's commands.**

| Command | What it does |
| --- | --- |
| `npm run connector:month-end` | The practice connector on `data-month-end/`, at `http://127.0.0.1:8761/mcp`. The same four tools |
| `npm run replay -- <trace> [--parts 1,30] [--removals]` | Reads a trace back. No key, no network |
| `npm run month-end -- [--out traces/<name>.jsonl] [--yes]` | One live session on your own loop. Without `--yes` it prints the budget and sends nothing |
| `npm run test:session` | The session's offline tests |

**The worker's instructions.** One file holds the worker's rules: the newest `prompts/ap-worker.v<N>.md`, which is `v2` at the start. The session runs on it without its date sentence, because the session's first message gives the day. `agents/ap-worker.md` is built from the same file by `npm run agent:build`.

**The trigger.** The summary's trigger for this session is in `sessions/month-end.config.json`: 50,000 input tokens, the lowest the API takes. `find_vendor` returns the AP team's note on the vendor, and in `data-month-end/` each note is long, so the tool results reach the trigger before the review ends.

The offline tests at `lab26-start`, none of which needs a key:

| Command | Passes |
| --- | --- |
| `npm run typecheck`, `npm run typecheck:sdk`, `npm run typecheck:portal` | clean |
| `npm run test:session` | 15 |
| `npm run test:output`, `npm run test:port` | 62 with 3 skipped, and 10 with 1 skipped |
| `npm run test:eval`, `npm run test:hosted`, `npm run test:portal` | 61, 32 and 55 |
| `npm run test:loop`, `npm run test:sdk` | 32 and 15 |
| `npm test`, `npm run test:auth`, `npm run test:promptfoo` | 4, 30 and 3 |
| `npm run test:output:py`, `npm run test:eval:py`, `npm run test:hosted:py`, `npm run test:loop:py`, `npm run test:sdk:py` | 12 with 2 skipped, 11, 7, 22 and 13 |
| `npm run check:py`, `npm run typecheck:py`, `npm run typecheck:sdk:py`, `npm run typecheck:hosted:py`, `npm run typecheck:eval:py` | 0 errors |

You write this lab's own tests in Tasks 1 to 5. Add each new test file to `test:session` in `package.json`.
"""

KIT_SCRIPTS = {
    "replay": "tsx scripts/replay.ts",
    "month-end": "tsx scripts/month-end.ts",
    "connector:month-end": "cd py && uv run --locked python -m brightline_ap.practice_connector --data=data-month-end --port=8761",
    "test:session": "vitest run tests/session-trace.spec.ts",
}
KIT_DENY = ["data-month-end/**", "sessions/month-end.md", "sessions/month-end-tool-results.jsonl", "traces/month-end-drift.jsonl", "traces/hosted-month-end-events.jsonl"]

PC_OLD_ROOT = 'ROOT = pathlib.Path(__file__).parents[2]\n'
PC_NEW_ROOT = PC_OLD_ROOT + '''

def _option(name: str) -> str | None:
    """--name=value from the command line."""
    return next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith(f"--{name}=")), None)


# Lab 26: the month-end session reads a data folder of its own (--data=data-month-end, or PRACTICE_DATA).
# The default is data/, so every earlier lab's command answers as it did. Policies always come from docs/policies/.
DATA_FOLDER = _option("data") or os.environ.get("PRACTICE_DATA") or "data"
if not re.fullmatch(r"data(-[a-z0-9-]+)?", DATA_FOLDER) or not (ROOT / DATA_FOLDER).is_dir():
    raise SystemExit(f"No data folder {DATA_FOLDER!r} in this repository.")
'''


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


def json_edit(root, rel, change):
    p = root / rel
    c = json.loads(p.read_text(encoding="utf-8"))
    change(c)
    p.write_text(json.dumps(c, indent=2) + "\n", encoding="utf-8")


def write_generated(out, files):
    (out / FOLDER).mkdir(exist_ok=True)
    for name, rows in files.items():
        write_csv(out / FOLDER / name, rows)
    (out / FOLDER / "README.md").write_text(data_readme(files), encoding="utf-8")
    results = tool_results(out, files)      # the connector's code reads the folder just written
    if results is not None:
        (out / "sessions/month-end-tool-results.jsonl").write_text(results_text(results), encoding="utf-8")
        (out / "traces/hosted-month-end-events.jsonl").write_text(hosted_events(files, results), encoding="utf-8")


def build_kit(out):
    assert not out.exists(), f"{out} exists: remove it first"
    assert venv_python() is not None, "install Lab 25's end state first (cd py && uv sync --locked): the practice connector's code makes the tool results"
    copy_tracked(START, out)
    copy_tree(HERE / "new", out)
    edit(out, "py/brightline_ap/practice_connector.py",
         ("import secrets\n", "import secrets\nimport sys\n"), (PC_OLD_ROOT, PC_NEW_ROOT),
         ('    with (ROOT / "data" / name).open(newline="") as f:', '    with (ROOT / DATA_FOLDER / name).open(newline="") as f:'),
         ('    """One CSV file from data/, the folder `npm run tenant:load -- --folder data` reads."""', '    """One CSV file from the data folder: data/, the folder `npm run tenant:load -- --folder data` reads, unless another is named."""'),
         ('    port = int(os.environ.get("PRACTICE_PORT", "8760"))', '    port = int(_option("port") or os.environ.get("PRACTICE_PORT", "8760"))'),
         ("    npm run connector:practice          (listens on http://127.0.0.1:8760/mcp)\n",
          "    npm run connector:practice          (listens on http://127.0.0.1:8760/mcp)\n    npm run connector:month-end         (Lab 26: data-month-end/, on http://127.0.0.1:8761/mcp)\n"))
    files = month_end_data(out)
    write_generated(out, files)

    append(out, "AGENTS.md", AGENTS_SECTION)
    append(out, "README.md", README_SECTION)
    append(out, ".gitignore", "# Lab 26: the memory handler's folders, one for each person and company. A run's progress file is never committed.\ndata/memory/\n# Lab 26: a live session's trace, until you choose to keep it under another name.\ntraces/month-end-live.jsonl\n")
    scripts(out, KIT_SCRIPTS)
    def deny(s):
        d = s["permissions"]["deny"]
        at = d.index("Edit(data/invoices/new/**)") + 1
        d[at:at] = [f"Edit({x})" for x in KIT_DENY]
    json_edit(out, ".claude/settings.json", deny)
    old = '    { "action": "edit", "resource": "data/invoices/new/**", "effect": "deny" },\n'
    edit(out, "opencode.jsonc", (old, old + "".join(f'    {{ "action": "edit", "resource": "{x}", "effect": "deny" }},\n' for x in KIT_DENY)))
    json_edit(out, "tsconfig.json", lambda c: c["exclude"].extend(["scripts/replay.ts", "scripts/month-end.ts", "tests/session-helpers.ts"]))
    json_edit(out, "tsconfig.loop.json", lambda c: c["include"].extend(["scripts/replay.ts", "scripts/month-end.ts", "tests/session-helpers.ts"]))
    report(out)
    print("build_lab26: kit written. Now: sync_docs.py.")


# ---------------------------------------------------------------------------------------------------------
# The figures the keys quote, recomputed from the folder.
# ---------------------------------------------------------------------------------------------------------
def report(root):
    files = month_end_data(root)
    f = figures(files)
    kinds = {}
    for r in files["invoices.csv"]:
        if r["status"] == "open":
            kinds.setdefault(kind_of(r, files), []).append(r["invoice_number"])
    print(f"April 30: {f['open']} open invoices, {dollars(f['total'])}; {f['past_due']} past due, {f['no_due']} with no due date")
    print("reference decisions (a stand-in, from the data): " + "; ".join(f"{k}: {', '.join(v)}" for k, v in kinds.items()))
    print(f"notes: {NOTE_LINES} log lines a vendor, {min(f['note_chars'].values()):,} to {max(f['note_chars'].values()):,} characters; "
          f"{3 * f['open'] + (f['open'] + 9) // 10} tool calls in {3 * f['open'] + (f['open'] + 9) // 10 + 1} turns")
    return files, f, kinds


def is_end_state(root):
    return (root / "src/loop/memory.ts").exists()


def check(root):
    """Recompute, and compare with what the folder holds. Returns the number of problems."""
    bad = []
    files, f, kinds = report(root)
    end = is_end_state(root)
    for name, rows in files.items():
        out = io.StringIO()
        w = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n"); w.writeheader(); w.writerows(rows)
        if (root / FOLDER / name).read_text(encoding="utf-8") != out.getvalue():
            bad.append(f"{FOLDER}/{name} differs from the builder's")
    if (root / FOLDER / "README.md").read_text(encoding="utf-8") != data_readme(files):
        bad.append(f"{FOLDER}/README.md differs")
    if (f["open"], f["total"]) != (20, 4_671_513 + 266_600 + 648_000 + 194_000 + 112_500):
        bad.append("April 30 is not 20 open invoices at the builder's total")
    for r in files["invoices.csv"]:
        if r["due_date"]:
            d = datetime.date.fromisoformat(r["invoice_date"]) + datetime.timedelta(days=TERM_DAYS[r["terms"]])
            if d.isoformat() != r["due_date"]:
                bad.append(f"{r['invoice_number']}'s due date is not its date plus its terms")
    if RUN_DATE.strftime("%A") != "Friday" or LAB_DATE.strftime("%A") != "Monday":
        bad.append("the lab's two dates are not a Friday and a Monday")
    if sum(len(v) for k, v in kinds.items() if k != "ok") < 6:
        bad.append("too few problems for the story")
    session = (root / "sessions/month-end.md").read_text(encoding="utf-8")
    if f"> {REQUEST}\n" not in session or re.search(r"policy line", session.split("## The steps")[1], re.I):
        bad.append("sessions/month-end.md must hold Dave's request word for word, and steps that do not restate his rule")
    config = json.loads((root / "sessions/month-end.config.json").read_text(encoding="utf-8"))
    if (config["model"], config["limits"]["maxCostUsd"], config["summary"]["trigger_tokens"], config["date"]) != (MODEL, BUDGET_USD, TRIGGER, RUN_DATE.isoformat()):
        bad.append("sessions/month-end.config.json does not hold the model, the $1.00 budget, the trigger and the date")
    if config["prices"]["checked_on"] or any(config["prices"][k] for k in ("input", "output", "cacheWrite", "cacheRead")):
        bad.append("the session's prices must be empty: no price was read for a run")
    results = tool_results(root, files)
    if results is not None:
        if (root / "sessions/month-end-tool-results.jsonl").read_text(encoding="utf-8") != results_text(results):
            bad.append("sessions/month-end-tool-results.jsonl differs from the practice connector's own answers")
        if (root / "traces/hosted-month-end-events.jsonl").read_text(encoding="utf-8") != hosted_events(files, results):
            bad.append("traces/hosted-month-end-events.jsonl differs from the builder's")
    hosted = [json.loads(l) for l in (root / "traces/hosted-month-end-events.jsonl").read_text(encoding="utf-8").splitlines()]
    if hosted[0].get("scripted") is not True or "SCRIPTED, NOT RECORDED" not in hosted[0].get("note", "") or sum(e["type"] == "agent.thread_context_compacted" for e in hosted) != 1:
        bad.append("the hosted events must open with the scripted notice and hold one compaction event")
    empty = json.loads((root / "tests/fixtures/compaction/empty-summary.json").read_text(encoding="utf-8"))
    if empty.get("scripted") is not True or "SCRIPTED, NOT RECORDED" not in empty["note"] or empty["response"]["content"][0] != {"type": "compaction", "content": None, "encrypted_content": None}:
        bad.append("the empty-summary fixture must say it is scripted, and open with a summary block with no content")
    drift = root / "traces/month-end-drift.jsonl"
    if drift.exists():
        first = json.loads(drift.read_text(encoding="utf-8").split("\n", 1)[0])
        if first.get("recorded") is not True and not (first.get("scripted") is True and "SCRIPTED, NOT RECORDED" in first.get("note", "")):
            bad.append("traces/month-end-drift.jsonl is neither a recorded run nor marked scripted")
        else:
            bad.append("traces/month-end-drift.jsonl is here: change this check and verify-tags.sh to expect it, and fill the keys' TODO(run)")
    v2 = (root / "prompts/ap-worker.v2.md").read_text(encoding="utf-8")
    if "for each" in v2 or "cite the line the policy tool returned" not in v2:
        bad.append('prompt version 2 must ask for a citation and must not say "for each" (the facts file, C26.3)')
    if not end:
        for rel in ("prompts/ap-worker.v3.md", "src/loop/memory.ts", "src/loop/compaction.ts", "prompts/month-end-summary.v1.md", "tests/fixtures/review", "src/sdk/vendor-lookup.ts", "data/memory"):
            if (root / rel).exists():
                bad.append(f"{rel} is the reader's to make, and it is in the kit")
        if "checkReview" in (root / "src/hosted/check-triage.ts").read_text(encoding="utf-8") or '"fields"' in (root / "tools/ap-tools.json").read_text(encoding="utf-8"):
            bad.append("the review check and the cut at the tool are the reader's to make")
    else:
        bad += check_end_state(root, files)
    for b in bad:
        print(f"PROBLEM: {b}")
    print(f"check: {'the end state' if end else 'the kit'}; {len(bad)} problem(s)")
    return len(bad)


# ---------------------------------------------------------------------------------------------------------
# The end state: what a reader's six tasks leave.
# ---------------------------------------------------------------------------------------------------------
RULE = "Every invoice that a review calls a problem carries its own policy line."        # 26.7, the page's sentence
V3_LINE = f"- {RULE}\n"
V4_LINES = ("- In a review of many invoices, when you have the memory tool: before the first invoice, write the request word for word at the top of `/memories/month-end-progress.md`.\n"
            "- After each decision, add one line to that file: the invoice, the decision, its policy line if it is a problem, and the values you decided on, such as the vendor's terms or the purchase order's amount.\n")
CITE_LINE = "- When you state a policy rule, cite the line the policy tool returned, such as (po-matching.md:5).\n"
END_SCRIPTS = {
    "test:session": "vitest run tests/session-trace.spec.ts tests/review.spec.ts tests/memory.spec.ts tests/compaction.spec.ts tests/vendor-fields.spec.ts",
    "test:sdk": "vitest run tests/sdk.spec.ts tests/sdk-month-end.spec.ts",
    "check:review": "node scripts/check-review.ts",
    "month-end:sdk": "tsx scripts/sdk-month-end.ts",
}
# R9. Whose folder /memories is. R10. The clearing's trigger and its minimum to clear, below the session's
# size after Task 3's cut (about 14,000 input tokens by `size`), so it clears at least once: TODO(run).
CLEAR_TRIGGER, CLEAR_AT_LEAST = 8_000, 2_000
END_CONFIG = {
    "memory": {"company": "org_brightline", "person": "dave", "progress_file": "month-end-progress.md"},
    "clearing": {"beta": "context-management-2025-06-27", "type": "clear_tool_uses_20250919", "trigger_tokens": CLEAR_TRIGGER, "keep_tool_uses": 3,
                 "clear_at_least_tokens": CLEAR_AT_LEAST, "exclude_tools": ["memory"]},
    "after_summary": "send_progress_file",
}
# Task 4, step 3: a copy of the session's settings with the clearing left out, and find_vendor sent with no
# fields, so the long AP notes fill the window to the summary's trigger again. The record's runs 6 and 7 use it.
TASK4_CONFIG = "sessions/month-end.task-4.config.json"
TASK4_READ_ME = ("Task 4's copy of sessions/month-end.config.json (Task 4, step 3): the clearing is left out, and find_vendor_fields "
                 "\"none\" has the loop send each find_vendor call with no fields, so it returns every field as on Friday and the "
                 "AP notes fill the window to the summary's trigger, 50,000, again. Everything else is the same as the main file.")


def task4_config(main):
    c = {k: v for k, v in main.items() if k != "clearing"}
    c["_read_me"] = TASK4_READ_ME + " " + re.sub(r" TODO\(run\): the clearing's [^.]*\.", "", main["_read_me"])
    c["find_vendor_fields"] = "none"
    return c
FIELDS_DESCRIPTION = ("Only these fields of each vendor, with its vendor_id: any of vendor_name, terms, bank_account_last4, note. "
                      "Name the ones you will use. Leave it empty for every field.")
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


def built_agent_body(root, version):
    """As scripts/lib/agent-files.ts builds it: the prompt without its date sentence, then the hosted worker's lines."""
    rules = re.sub(r' ?Today is [^.\n]*\.(?: "This week" means [^.\n]*\.)?', "", (root / f"prompts/ap-worker.v{version}.md").read_text(encoding="utf-8")).rstrip()
    return rules + "\n" + (root / "prompts/ap-worker.hosted.md").read_text(encoding="utf-8").strip() + "\n"


def review_fixture(files, results, review):
    """One run's events, in the shapes the morning triage's fixtures use, with find_vendor asked for the terms only."""
    n = 0
    def ev(kind, **more):
        nonlocal n
        n += 1
        at = datetime.datetime(2027, 4, 30, 20, 10, 0) + datetime.timedelta(seconds=n)
        return {"id": f"sevt_{n:04d}", "type": kind, "processed_at": at.isoformat() + ".000Z", **more}
    text = lambda t: [{"type": "text", "text": t}]
    terms = {r["vendor_id"]: r["terms"] for r in files["vendors.csv"]}
    out = [ev("user.message", content=text(first_message())), ev("session.status_running")]
    for l in results:
        given, answer = {k: v for k, v in l["input"].items() if v is not None}, l["text"]
        if l["tool"] == "find_vendor":
            given["fields"] = ["terms"]
            answer = json.dumps({"vendors": [{"vendor_id": given["vendor_id"], "terms": terms[given["vendor_id"]]}]}, indent=2)
        use = ev("agent.mcp_tool_use", mcp_server_name="brightline-ap", name=l["tool"], input=given, evaluated_permission="allow")
        out += [use, ev("agent.mcp_tool_result", mcp_tool_use_id=use["id"], is_error=not l["ok"], content=text(answer))]
    out += [ev("agent.message", content=text("The review:\n\n" + review_block(review))), ev("session.status_idle", stop_reason={"type": "end_turn"}, stop_details=None)]
    return json.dumps(out, indent=1) + "\n"


REVIEW_FIXTURES_README = """# The review check's three fixtures

Each file is one run's events, in the shapes `src/hosted/check-triage.ts` reads. They were made by script
from the lab's data (`data-month-end/` and `docs/policies/`), as Task 1, step 4 asks: the tool results are
the practice connector's own answers, and the review is a stand-in written from the data. **None is a
recorded run, and no model wrote any part of one.** The decisions in them are not the worker's: the check
never reads whether a decision is right.

| File | The review in it | The check |
| --- | --- | --- |
| `passes.json` | 20 entries, and each of the 7 problems has a policy line that `search_policy` returned | passes |
| `problem-without-line.json` | The same, but INV-8342 is a problem with a reason and no line | fails, on INV-8342 |
| `line-not-returned.json` | The same, but INV-8340 cites `docs/policies/payments.md:2`, a file that does not exist | fails, on INV-8340 |
"""


def review_fixtures(files, results):
    good = reference_review(files, results)
    def changed(invoice, change):
        return [({**e, "reason": change(e["reason"])} if e["invoice"] == invoice else e) for e in good]
    no_line = changed("INV-8342", lambda r: re.sub(r" \([^)]*\)\.$", ".", r))
    wrong = changed("INV-8340", lambda r: re.sub(r"\([^)]*\)", "(docs/policies/payments.md:2)", r))
    assert no_line != good and wrong != good and sum(e["decision"] == "problem" for e in good) == 7
    return {"passes.json": review_fixture(files, results, good), "problem-without-line.json": review_fixture(files, results, no_line),
            "line-not-returned.json": review_fixture(files, results, wrong), "README.md": REVIEW_FIXTURES_README}


def build_end_state(out):
    assert KIT.is_dir(), "build the kit first"
    if out.exists():
        clear_keeping_installs(out)
    copy_tracked(KIT, out)
    copy_tree(HERE / "solution", out)
    files = month_end_data(out)

    # Task 1: the review's check goes in beside the morning triage's.
    append(out, "src/hosted/check-triage.ts", (HERE / "parts/check-review.ts").read_text(encoding="utf-8"))

    # Task 2: two new versions of the worker's instructions, each a new file, and the hosted worker rebuilt.
    v2 = (out / "prompts/ap-worker.v2.md").read_text(encoding="utf-8")
    v3 = replace_once(v2, CITE_LINE, CITE_LINE + V3_LINE, "ap-worker.v2.md")
    (out / "prompts/ap-worker.v3.md").write_text(v3, encoding="utf-8")
    (out / "prompts/ap-worker.v4.md").write_text(v3.rstrip("\n") + "\n" + V4_LINES, encoding="utf-8")
    agent = (out / "agents/ap-worker.md").read_text(encoding="utf-8")
    head = re.match(r"^---\n[\s\S]*?\n---\n?", agent).group(0)
    (out / "agents/ap-worker.md").write_text(head + "\n" + built_agent_body(out, 4), encoding="utf-8")

    # Task 3: find_vendor takes an optional list of fields (decision E11), in the practice connector.
    edit(out, "py/brightline_ap/practice_connector.py",
         ('    name: Annotated[str | None, described("find_vendor", "name")] = None,\n) -> Any:\n    if "find_vendor" in BROKEN:',
          '    name: Annotated[str | None, described("find_vendor", "name")] = None,\n'
          '    fields: Annotated[list[str] | None, described("find_vendor", "fields")] = None,\n) -> Any:\n    if "find_vendor" in BROKEN:'),
         ('    return {"vendors": [{"vendor_id": v["vendor_id"], "vendor_name": v["vendor_name"], "terms": v["terms"],\n'
          '                         "bank_account_last4": LAST4.get(v["vendor_id"], ""), "note": NOTES.get(v["vendor_id"])}\n'
          '                        for v in sorted(found, key=lambda v: v["vendor_id"])]}\n',
          '    # Lab 26, Task 3: a caller may name the fields it needs. With none named, the answer is what it always was.\n'
          '    if fields is not None and (not fields or any(f not in VENDOR_FIELDS for f in fields)):\n'
          '        raise ToolError(f"fields may name only {\', \'.join(VENDOR_FIELDS)}. Leave it out for every field.")\n'
          '    keep = VENDOR_FIELDS if fields is None else tuple(f for f in VENDOR_FIELDS if f in fields)\n'
          '    full = [{"vendor_id": v["vendor_id"], "vendor_name": v["vendor_name"], "terms": v["terms"],\n'
          '             "bank_account_last4": LAST4.get(v["vendor_id"], ""), "note": NOTES.get(v["vendor_id"])}\n'
          '            for v in sorted(found, key=lambda v: v["vendor_id"])]\n'
          '    return {"vendors": [{"vendor_id": v["vendor_id"], **{f: v[f] for f in keep}} for v in full]}\n'),
         ("def unknown_vendor(vendor_id: str) -> str:", 'VENDOR_FIELDS = ("vendor_name", "terms", "bank_account_last4", "note")\n\n\ndef unknown_vendor(vendor_id: str) -> str:'))
    def tool(specs):
        s = specs[0]
        assert s["name"] == "find_vendor"
        s["description"] = replace_once(s["description"], " Read-only.", " To get less, name the fields you need in fields. Read-only.", "ap-tools.json")
        s["input_schema"]["properties"]["fields"] = {"type": ["array", "null"], "items": {"type": "string", "enum": ["vendor_name", "terms", "bank_account_last4", "note"]}, "description": FIELDS_DESCRIPTION}
        s["input_schema"]["required"].append("fields")
    json_edit(out, "tools/ap-tools.json", tool)

    # Tasks 2 to 4: the session's settings.
    def settings(c):
        c["_read_me"] = c["_read_me"].replace("TODO(editor): the limits and the trigger below are proposals (the facts file, O26.4 and O26.8).",
                                              "TODO(editor): the limits, the summary's trigger and the memory folder's owner are proposals (the facts file, O26.4 and O26.8). TODO(run): the clearing's trigger_tokens and clear_at_least_tokens are proposals until a run sets them.")
        c["summary"]["instructions_file"] = "prompts/month-end-summary.v1.md"
        c.update(END_CONFIG)
    json_edit(out, "sessions/month-end.config.json", settings)
    main = json.loads((out / "sessions/month-end.config.json").read_text(encoding="utf-8"))
    (out / TASK4_CONFIG).write_text(json.dumps(task4_config(main), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    results = tool_results(out, files)
    assert results is not None
    (out / "tests/fixtures/review").mkdir(parents=True, exist_ok=True)
    for name, text in review_fixtures(files, results).items():
        (out / "tests/fixtures/review" / name).write_text(text, encoding="utf-8")

    # Task 6, run two: the sentence from Task 2 goes into AGENTS.md, by the person's approval.
    edit(out, "AGENTS.md", ("## The long session (Chapter 26)\n\n", f"## The long session (Chapter 26)\n\n- {RULE}\n"))
    append(out, "README.md", (HERE / "solution-readme-section.md").read_text(encoding="utf-8"))
    append(out, "docs/deploy.md", (HERE / "solution-deploy-section.md").read_text(encoding="utf-8"))
    scripts(out, END_SCRIPTS)
    json_edit(out, "tsconfig.json", lambda c: c["exclude"].append("scripts/sdk-month-end.ts"))
    json_edit(out, "tsconfig.sdk.json", lambda c: c["include"].extend(["scripts/sdk-month-end.ts", "src/loop/memory.ts", "src/loop/session-instructions.ts"]))
    report(out)
    print("build_lab26: end state written")


def check_end_state(root, files):
    bad = []
    v2, v3, v4 = ((root / f"prompts/ap-worker.v{n}.md").read_text(encoding="utf-8") for n in (2, 3, 4))
    if [l for l in v3.split("\n") if l not in v2.split("\n")] != [V3_LINE.rstrip("\n")] or RULE not in v3:
        bad.append("prompt version 3 is not version 2 with the one sentence added")
    if v4 != v3.rstrip("\n") + "\n" + V4_LINES or "/memories/month-end-progress.md" not in v4:
        bad.append("prompt version 4 is not version 3 with the progress file's two lines")
    agent = (root / "agents/ap-worker.md").read_text(encoding="utf-8")
    if not agent.endswith("---\n\n" + built_agent_body(root, 4)):
        bad.append("agents/ap-worker.md is not built from prompt version 4")
    if f"- {RULE}\n" not in (root / "AGENTS.md").read_text(encoding="utf-8"):
        bad.append("AGENTS.md does not hold the sentence from Task 2")
    c = json.loads((root / "sessions/month-end.config.json").read_text(encoding="utf-8"))
    if c.get("clearing", {}).get("keep_tool_uses") != 3 or c.get("clearing", {}).get("exclude_tools") != ["memory"] or c.get("memory", {}).get("progress_file") != "month-end-progress.md":
        bad.append("the session's settings must keep the last 3 tool uses, leave the memory tool out of the clearing, and name the progress file")
    if (c.get("clearing", {}).get("trigger_tokens"), c.get("clearing", {}).get("clear_at_least_tokens")) != (CLEAR_TRIGGER, CLEAR_AT_LEAST):
        bad.append(f"the clearing's trigger and minimum must be R10's, {CLEAR_TRIGGER:,} and {CLEAR_AT_LEAST:,}")
    t4 = root / TASK4_CONFIG
    if not t4.is_file() or json.loads(t4.read_text(encoding="utf-8")) != task4_config(c):
        bad.append(f"{TASK4_CONFIG} must be the main settings with the clearing left out and find_vendor_fields \"none\"")
    summary = (root / "prompts/month-end-summary.v1.md").read_text(encoding="utf-8")
    if "word for word" not in summary or not summary.rstrip().endswith("Do not call any tool. Answer with the summary as text only."):
        bad.append("the summary's instructions must keep the request word for word and end by forbidding tool calls")
    results = tool_results(root, files)
    if results is not None:
        for name, text in review_fixtures(files, results).items():
            if (root / "tests/fixtures/review" / name).read_text(encoding="utf-8") != text:
                bad.append(f"tests/fixtures/review/{name} differs from the builder's")
    if "data/memory/" not in (root / ".gitignore").read_text(encoding="utf-8") or (root / "data/memory").exists():
        bad.append("data/memory/ must be ignored by git, and no progress file may be in the reference build")
    sub = (root / "src/sdk/vendor-lookup.ts").read_text(encoding="utf-8")
    if 'tools: ["mcp__brightline__find_vendor"]' not in sub:
        bad.append("vendor-lookup's only tool must be find_vendor")
    return bad


if __name__ == "__main__":
    commands = ("kit", "end-state", "check", "size", "scripted-drift")
    if len(sys.argv) < 3 or sys.argv[1] not in commands:
        sys.exit(__doc__)
    target = pathlib.Path(sys.argv[2]).resolve()
    if sys.argv[1] == "kit":
        build_kit(target)
    elif sys.argv[1] == "end-state":
        build_end_state(target)
    elif sys.argv[1] == "size":
        sys.exit(size(target))
    elif sys.argv[1] == "scripted-drift":
        text, facts = scripted_drift(target)
        pathlib.Path(sys.argv[3]).write_text(text, encoding="utf-8")
        print(f"scripted-drift: {facts['turns']} turns; the summary at turn {facts['summary_turn']}, after {facts['decided_before']} invoices; "
              f"problems after it, each with no line: {', '.join(facts['fails'])}")
        print("SCRIPTED, NOT RECORDED. Use it as traces/month-end-drift.jsonl only after three recorded tries did not lose the rule, and say so on the lab's page.")
    else:
        sys.exit(1 if check(target) else 0)
