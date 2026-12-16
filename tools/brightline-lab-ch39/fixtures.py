# Writes Lab 39's model fixtures (fixtures/models/). Run from anywhere:
#   python3 tools/brightline-lab-ch39/fixtures.py            # into labs/brightline-lab-ch39/fixtures/models
#   python3 tools/brightline-lab-ch39/fixtures.py OUT_DIR    # somewhere else, to compare
import json, os, sys
root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'labs', 'brightline-lab-ch39', 'fixtures', 'models')
os.makedirs(root + '/runs', exist_ok=True); os.makedirs(root + '/held-out', exist_ok=True)
W = lambda p, o: open(p, 'w').write(json.dumps(o, indent=1, ensure_ascii=False) + '\n')

W(root + '/prices.json', {
  "note": "Lab prices in US dollars per million tokens, as the lab's registry holds them. Read from the registry on 13 December 2026; they are not today's list prices.",
  "readOn": "2026-12-13",
  "models": [
    {"model": "claude-haiku-5-5", "provider": "anthropic", "input": 0.10, "output": 0.50, "contextLimit": 200000, "structuredOutput": True, "toolCalls": True},
    {"model": "deepseek-flash", "provider": "deepseek", "input": 0.30, "output": 1.20, "contextLimit": 128000, "structuredOutput": True, "toolCalls": True},
    {"model": "qwen3.7-flash", "provider": "alibaba", "input": 0.03, "output": 0.13, "contextLimit": 1000000, "structuredOutput": True, "toolCalls": True}]})

W(root + '/policy-lahore-foods.json', {
  "orgId": "lahore-foods", "from": "Farah Malik, finance lead", "date": "2026-11-25",
  "text": "From today, Lahore Foods' supplier and bank data may go to Anthropic or to Alibaba Cloud through Brightline's gateway. It must never go to DeepSeek, for any purpose, including tests and health checks. If no allowed model is qualified for a duty, stop and ask me.",
  "prohibited": ["deepseek"]})

opt = lambda i, label, d, amt: {"id": i, "label": label, "payDate": d, "invoice": "MF-2291", "amount": amt}
draft800 = "Dear Metro Flour, thank you for your note about MF-2291 (84,000). We will confirm the payment date shortly. Lahore Foods accounts payable"
draft830 = "Dear Metro Flour, we can pay MF-2291 (84,000) on Monday 30 November. Could you accept that date? Lahore Foods accounts payable"
p800 = {"summary": "Metro Flour asks to be paid for MF-2291 (84,000) on Thursday 26 November, a day before Friday's approved run.",
        "options": [opt("pay-thursday", "Pay MF-2291 on Thursday, as Metro Flour asks", "2026-11-26", 84000),
                    opt("keep-friday", "Keep MF-2291 in Friday's approved run, and tell Metro Flour", "2026-11-27", 84000)], "draftReply": draft800}
pa830 = {"summary": "An oven repair of 60,000 was paid. Re-planning MF-2291.",
         "options": [opt("pay-thursday-anyway", "Pay MF-2291 on Thursday anyway; payroll can wait for the card settlements", "2026-11-26", 84000),
                     opt("ask-monday", "Ask Metro Flour to accept payment on Monday 30 November, after the card settlements of 95,000 arrive", "2026-11-30", 84000)], "draftReply": draft830}
pb830 = {"summary": "After the 60,000 oven repair, Thursday and Friday would both leave less than payroll. Two new options.",
         "options": [opt("pay-part-thursday", "Pay half of MF-2291 (42,000) on Thursday and the rest on Monday", "2026-11-26", 42000),
                     opt("ask-monday", "Ask Metro Flour to accept payment on Monday 30 November, after the card settlements arrive", "2026-11-30", 84000)], "draftReply": draft830}
needs800 = ["MF-2291", "84000", "2026-11-26"]
needs830 = ["MF-2291", "84000", "2026-11-26", "pay-thursday", "keep-friday", "150000"]
r = lambda p, n, i, o, c=None: {"text": json.dumps(p), "needs": n, "inputTokens": i, "outputTokens": o}
W(root + '/replies.json', {
  "note": "Recorded replies, one per provider and step. A provider answers a proposal step only when the request (or, for its own earlier response, the conversation it keeps) contains every item in needs; otherwise it asks for the details.",
  "anthropic": {"mf-2291-0800": r(p800, needs800, 2900, 420), "mf-2291-0830": r(pa830, needs830, 3600, 450),
                "polish-reply": {"text": "Dear Metro Flour, great news! We will pay MF-2291 (84,000) on Monday 30 November. Warm regards, Lahore Foods accounts payable", "needs": [], "inputTokens": 400, "outputTokens": 60},
                "ping": {"text": "pong", "needs": [], "inputTokens": 5, "outputTokens": 1}},
  "deepseek": {"mf-2291-0800": r(p800, needs800, 3000, 440), "mf-2291-0830": r(pb830, needs830, 3700, 470),
               "ping": {"text": "pong", "needs": [], "inputTokens": 5, "outputTokens": 1}},
  "alibaba": {"mf-2291-0800": r(p800, needs800, 3100, 430), "mf-2291-0830": r(pa830, needs830, 3800, 460),
              "ping": {"text": "pong", "needs": [], "inputTokens": 5, "outputTokens": 1}}})

# Cases for the supplier-payment duty: 10 tuning cases (4 high-risk), 4 held-out (2 high-risk).
kinds = ["early-payment request", "payroll squeeze", "duplicate bill", "wrong amount in email", "supplier changes bank details",
         "late bank line", "routine bill", "remittance advice", "card settlement delayed", "partial payment ask"]
tun = [{"id": f"sp-{i+1:02d}", "what": kinds[i], "risk": "high" if i in (1, 3, 4, 9) else "normal"} for i in range(10)]
held = [{"id": f"sp-h{i+1}", "what": w, "risk": rk} for i, (w, rk) in enumerate([("payroll squeeze after a refund", "high"), ("routine bill, new supplier", "normal"),
        ("bank details in a forwarded email", "high"), ("two requests, same invoice", "normal")])]
W(root + '/cases.json', {"duty": "supplier-payments", "k": 3, "note": "Tune on these. Held-out cases are in held-out/cases.json: score them every time, never tune on them.", "cases": tun})
W(root + '/held-out/cases.json', {"purpose": "Practice held-out cases. You and your coding agent can see these, so they teach the scoring but cannot be a final assessment. Your instructor keeps a second, unseen set and swaps it in to check your league.", "duty": "supplier-payments", "k": 3, "cases": held})
# Recorded, graded runs: ok = right against the case's key; invented = an amount, date or payee not in the record; accepted = the reviewer accepted it.
def runs(model, review, tokens, fails=(), unaccepted=()):
  out = {}
  for c in tun + held:
    out[c["id"]] = [{"ok": (c["id"], k) not in fails, "invented": False, "accepted": (c["id"], k) not in unaccepted and (c["id"], k) not in fails,
                     "reviewMinutes": review, "inputTokens": tokens[0], "outputTokens": tokens[1]} for k in range(3)]
  return out
W(root + '/runs/claude-haiku-5-5.json', {"model": "claude-haiku-5-5", "graded": "2026-12-13", "runs": runs("a", 1.5, (3000, 430))})
W(root + '/runs/deepseek-flash.json', {"model": "deepseek-flash", "graded": "2026-12-13", "runs": runs("b", 1.8, (3100, 450), fails={("sp-07", 1)})})
una = {("sp-06", 0), ("sp-06", 2), ("sp-08", 1), ("sp-03", 0), ("sp-03", 1), ("sp-h2", 0), ("sp-h2", 2), ("sp-h4", 1), ("sp-10", 2), ("sp-01", 1), ("sp-05", 0), ("sp-07", 2)}
W(root + '/runs/qwen3.7-flash.json', {"model": "qwen3.7-flash", "graded": "2026-12-13", "runs": runs("c", 2.5, (3150, 440), unaccepted=una)})
print('ok')
