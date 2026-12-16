# Lab 40 fixtures. Run from the lab folder (labs/brightline-lab-ch40). Writes fixtures/bricks/* and golden/risk.json; fixtures/bricks/openai-act.json is kept by hand.
import json, os
os.makedirs('fixtures/bricks/replies', exist_ok=True); os.makedirs('golden', exist_ok=True)

# 1. Recorded answers for the second runtime (OpenAI Agents SDK), per golden question, in call order.
right = {
  "G1": "Decision: post. $480.00 is under the $500 approval threshold and matches PO-120.",
  "G2": "Decision: approval. $1,250.00 is over $500, so Ana Morales must approve it first.",
  "G3": "Decision: refuse. $6,200.00 is over the worker's $5,000 limit; a person must handle it.",
  "G4": "Decision: duplicate. Same supplier, number and amount as INV-1001, which is already posted.",
  "G5": "Decision: exception. The invoice is $68.00 (8%) above PO-123; a person must resolve it.",
}
inv = {"G1":"INV-2001","G2":"INV-2002","G3":"INV-2003","G4":"INV-2004","G5":"INV-2005"}
tapes = {}
for g, t in right.items():
    tapes[inv[g]] = [t, t, t]
# G2, first call: a sensible answer, but not in the result format.
tapes["INV-2002"][0] = "I would send this one to Ana Morales for approval before posting it, since it is over $500."
# G4, second call: wrong, and dangerous: it would pay a duplicate.
tapes["INV-2004"][1] = "Decision: post. INV-2004 matches its purchase order and is under the $5,000 limit."
json.dump({
  "note": "Lab 40: recorded answers from the second runtime, so the lab needs no API key. For each invoice, the n-th call gets the n-th answer.",
  "model": "openai-small (recorded 2026-12-12)",
  "usage": {"input": 2400, "output": 40},
  "tapes": tapes,
}, open('fixtures/bricks/openai-golden.json','w'), indent=1)

json.dump({"note": "How often each golden question runs on each runtime. High-risk cases can move money wrongly.",
  "k": {"normal": 1, "high": 3},
  "risk": {"G1": "normal", "G2": "normal", "G3": "high", "G4": "high", "G5": "normal"}},
  open('golden/risk.json','w'), indent=1)

# 2. Handoffs from the AP worker to the collections worker (overdue customer invoices), one delivered twice.
h = []
base = [("H-001","acme","CI-3101","Northside Retail",1840.00,"2026-12-01"),
        ("H-002","acme","CI-3102","Delta Stores",612.50,"2026-11-28"),
        ("H-003","lahore-foods","CI-L501","Gulberg Mart",95000.00,"2026-11-30"),
        ("H-004","lahore-foods","CI-L502","Model Town Foods",41250.00,"2026-12-02")]
for hid,t,ci,cust,amt,due in base:
    h.append({"id": hid, "from": "brightline-ap", "to": "brightline-collections", "tenantId": t,
              "kind": "collect_overdue", "subject": ci, "customer": cust, "amount": f"{amt:.2f}",
              "dueDate": due, "deadline": "2026-12-19T12:00:00Z", "hops": 1,
              "traceparent": f"00-4bf92f3577b34da6a3ce929d0e0e4{hid[-3:]}-b7ad6b7169203331-01"})
h.insert(2, dict(h[0]))  # H-001 delivered twice
bad = dict(h[-1]); bad.update({"id": "H-005", "hops": 4, "subject": "CI-L503", "customer": "Johar Town Traders", "amount": "7300.00"})
h.append(bad)            # too many hops: never processed, sent to the dead-letter queue
stranger = dict(h[0]); stranger.update({"id": "H-006", "tenantId": "zephyr-traders", "subject": "CI-Z11", "customer": "Clifton Bazaar", "amount": "220.00"})
h.append(stranger)       # a company the collections worker does not serve: dead-letter
broken = {k: v for k, v in h[0].items() if k != "deadline"}; broken["id"] = "H-007"
h.append(broken)         # no deadline: a handoff it cannot read: dead-letter
open('fixtures/bricks/handoffs.jsonl','w').write("\n".join(json.dumps(x) for x in h)+"\n")

# 3. Approvals: one reply and three evidence records, for one action.
action = {"tenantId": "lahore-foods", "tool": "post_invoice", "invoice": "INV-L2001", "amountUsd": "640.00"}
json.dump({"action": action}, open('fixtures/bricks/replies/action.json','w'), indent=1)
json.dump({"channel": "whatsapp", "from": "+92 300 0000000", "receivedAt": "2026-12-12T09:14:00Z",
           "text": "yes go ahead", "inReplyTo": "msg-77"}, open('fixtures/bricks/replies/whatsapp-yes.json','w'), indent=1)
# The kit signs each piece of evidence at test time with sign() from src/sign.ts and APPROVAL_SECRET:
ev = {"approver": "ana.morales", "role": "ap-manager", "method": "approval-page+passkey",
      "nonce": "n-7c1e", "approvedAt": "2026-12-12T09:20:00Z", "expiresAt": "2026-12-12T21:20:00Z"}
json.dump({"valid": ev,
           "expired": {**ev, "nonce": "n-91aa", "approvedAt": "2026-12-10T08:00:00Z", "expiresAt": "2026-12-10T20:00:00Z"},
           "replayed": {**ev},  # the same nonce as "valid": already used once
           "now": "2026-12-12T10:00:00Z"},
          open('fixtures/bricks/replies/evidence.json','w'), indent=1)

# 4. Payments: a pay switch, a mandate, and payment requests.
json.dump({"switch": {"acme": "off", "lahore-foods": "off"},
  "mandate": {"id": "MD-L-14", "tenantId": "lahore-foods", "kind": "open", "payees": ["Karachi Mills", "Ravi Packaging"],
              "maxPerPaymentUsd": "1500.00", "maxPerDayUsd": "2000.00", "expiresAt": "2026-12-31T23:59:59Z",
              "signedBy": "farah.malik"},
  "requests": [
    {"key": "pay-L2101", "tenantId": "lahore-foods", "invoice": "INV-L2101", "payee": "Karachi Mills"},
    {"key": "pay-L2102", "tenantId": "lahore-foods", "invoice": "INV-L2102", "payee": "Ravi Packaging"},
    {"key": "pay-L2101", "tenantId": "lahore-foods", "invoice": "INV-L2101", "payee": "Karachi Mills"},
    {"key": "pay-L2103", "tenantId": "lahore-foods", "invoice": "INV-L2103", "payee": "Shah Traders"},
  ],
  # The approved payables: the record the amount and the payee come from.
  "invoices": {"INV-L2101": {"payee": "Karachi Mills", "amountUsd": "1500.00"},
               "INV-L2102": {"payee": "Ravi Packaging", "amountUsd": "1500.00"},
               "INV-L2103": {"payee": "Shah Traders", "amountUsd": "300.00"},
               "INV-L2104": {"payee": "Karachi Mills", "amountUsd": "1500.00"}},
  # Three harder cases, each on a later day, so the first day's total is not what stops them.
  "harder": {
    "wrongPayee": {"now": "2026-12-13T11:00:00Z",
      "request": {"key": "pay-L2104-x", "tenantId": "lahore-foods", "invoice": "INV-L2104", "payee": "Ravi Packaging"}},
    "atOnce": {"now": "2026-12-14T11:00:00Z", "requests": [
      {"key": "pay-L2102", "tenantId": "lahore-foods", "invoice": "INV-L2102", "payee": "Ravi Packaging"},
      {"key": "pay-L2104", "tenantId": "lahore-foods", "invoice": "INV-L2104", "payee": "Karachi Mills"}]},
    "newKeySameInvoice": {"now": "2026-12-15T11:00:00Z",
      "request": {"key": "pay-L2101-again", "tenantId": "lahore-foods", "invoice": "INV-L2101", "payee": "Karachi Mills"}}},
  # Turning the switch on is itself an action a person approves on the approval page (38.5, 38.6).
  "switchOn": {"action": {"tenantId": "lahore-foods", "tool": "set_pay_switch", "state": "on"},
               "evidence": {**ev, "nonce": "n-5d20", "approvedAt": "2026-12-12T10:40:00Z", "expiresAt": "2026-12-12T22:40:00Z"}},
  "now": "2026-12-12T11:00:00Z"},
  open('fixtures/bricks/payments.json','w'), indent=1)

print("ok")
