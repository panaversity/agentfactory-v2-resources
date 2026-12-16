# Lab 38: Run the reference day

Chapter 38 of *The AI Agent Factory*, Second Edition. This file is the book's page for this lab, [Lab 38: Run the reference day](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/ambient-ai-workers/lab/), so you can do the lab without the book.

**What you do.** Lahore Foods gives Brightline's AP worker a standing duty: watch supplier bills and the payment run, tell Farah Malik, the finance lead, when something is at risk, and ask her before paying anyone, changing the run or writing to a supplier. You make the worker ambient, and you test it on one fixed day, the reference day, with a restart in the middle.

**What you need.** Your Lab 37 folder (the First Reference Worker), or the lab's starting point. The setup from [32.8](https://agentfactory.panaversity.org/affordable-self-improving-ai-workers/choosing-the-foundation/set-up-once-with-claude-code/). No API key, no card and no Cloudflare account. Tasks 8 to 10 are optional.

**Download.** [brightline-lab-ch38.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch38.zip). It starts as the Lab 37 solution. It adds the reference day and three quiet days as events, Lahore Foods' books, recorded model replies, a stand-in supplier portal, a stand-in sandbox, and the kit test. Each task's answer key is its own download, such as [Task 1's answer key](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch38-key-task-1.md). For another task, change the number at the end of that address. The complete solution is one more download, [brightline-lab-ch38-answer-key.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch38-answer-key.zip). Unzip it outside your lab folder, so Claude Code cannot read it while you work, and open it only after you try.

**Where the lab is simpler than the chapter.** The portal and the sandbox are stand-ins in the folder, not Cloudflare's Browser Run and Sandbox, so the lab needs no paid plan. They behave like the real ones where it matters: an allowed-sites list, a session that can be lost, a one-time code for a person, a computer with no internet and a working folder that is gone unless you save it. The Ambient AI Workers bootcamp (steps 13 and 14) uses the real ones. The record is the local stand-in for Neon from Labs 33 to 37.

**How a task works.** Each task gives you a request to send to Claude Code, then **What good looks like**, then **Check before you approve**. Make a prediction, then check it.

**Core path.** Tasks 0 to 7, in three sittings. Task 4 is the longest. **Extension.** Task 8, the browser, Task 9, the computer, and Task 10, work nobody assigned, one sitting each. The core tasks are enough for the next chapter.

### The reference day

Tuesday 24 November 2026, in Lahore. At 07:00 the books show a balance of 210,000. Payroll of 120,000 is paid on 5 December. Card settlements of 95,000 are due on Monday 30 November. Friday's payment run, approved by Farah, pays Metro Flour's invoice MF-2291 (84,000). Farah's cash rule: until payroll is paid, the bank always holds the payroll amount, and a settlement counts only once its day has come.

| Time | Event |
| --- | --- |
| 07:30 | The duty's morning brief |
| 08:00 | Metro Flour asks to be paid for MF-2291 on Thursday, not in Friday's run |
| 08:01 | The same request again, with a different message ID, and 49 routine bills and remittance advices until 08:14 |
| 08:15 | The worker restarts. Nothing is kept in memory |
| 08:16 | The 08:00 message is delivered a second time |
| 08:30 | The bank shows an oven repair of 60,000 |

`fixtures/ambient/answer-key.json` is the day's answer, checked by a person. Leave it closed until you have predicted Task 4.

### Sitting 1: the duty and the events

#### Task 0. Start clean

Run `npm install`, then `npm test`. The earlier labs' tests pass. `tests/kit38.test.ts` fails on Tasks 1 to 7 and skips the three extension tasks, 8, 9 and 10. Read the failures: each one names the file it is waiting for.

#### Task 1. The duty as data

> Task 1. Read 38.2. Store Lahore Foods' supplier-payment duty in the record. The owner is farah@lahorefoods.example. The scope is supplier bills, the approved payment run, the bank balance and payroll. The sources are AP mail, the bank feed, the payment run and the calendar. It runs every weekday at 07:30 and whenever a supplier writes or money moves. It is quiet from eight at night to seven in the morning. Pay, change the run and send need approval. The target level is 3. Write src/ambient/duty.ts with a StandingDuty Zod schema, loadDuty, a readBack in plain words, and setDutyStatus that only the owner can use. Then look for any rule about this duty that lives only in a prompt.

**What good looks like:** the duty is one row that passes the schema. The read-back says when it runs and what it will ask first. Ayesha, a clerk, cannot pause it. Farah can, and the change is recorded. Claude finds the approval rule written into the Lahore Foods system prompt in `src/worker.ts` and moves it into the duty.

**Check before you approve.** Read the read-back aloud. Would Farah know from it alone what the worker will do without asking her?

#### Task 2. Each event once, each action once

> Task 2. Read 38.3. Write src/ambient/intake.ts. Record each event's key before anything else, as processing, and mark it done with complete only once its effects are saved. A delivery that finds a key still processing after a five-minute lease resumes it. Measure the lease on the worker's own clock, not the event's time. Route each event to a company by where it arrived, never by what its text says. Save a draft and its inbox item together in one transaction, under an action key.

**Predict first.** The first email is delivered again at 08:16. How many model calls will that cause?

**What good looks like:** zero. The same event twice is `duplicate`. An event the worker took and never finished, delivered again after the lease, is `resume`, and once `complete` has run it is `duplicate` for good. An event sent to an address no company owns is `refused`, even though its text names a company. A draft with an inbox item that has no title is not saved at all.

**Check before you approve.** Open the transaction. If the second insert fails, what is left in the record? And if the worker dies right after saving an event's key, what happens to that event?

#### Task 3. Code checks the money

> Task 3. Read 38.5. Write src/ambient/money.ts. It has the balance from the books and the bank lines after them, and the money on a given date. It also has checkOption, which refuses three kinds of option. It refuses one whose invoice or amount is not in the record, and one whose date is not a real calendar date or has passed. It refuses one that breaks Farah's cash rule. On the day you pay, the money left must still cover payroll, counting a settlement only once its day has come.

**What good looks like:** at eight, paying on Thursday leaves 126,000, which is above payroll, so it passes. After the 60,000 repair, it leaves 66,000, so it fails, and the reason names payroll. Paying on Monday, after the settlements, passes. "2026-11-31" and "tomorrow" are refused as not dates.

**Check before you approve.** Work out Monday by hand: 150,000 + 95,000 − 84,000. Does the code agree? And if the settlements arrive a day late, what should the worker do on Monday?

### Sitting 2: the day

#### Task 4. The reference day, with a restart

> Task 4. Read 38.4 and 38.5. Write src/ambient/day.ts with runDay, notifications and task. A supplier's request opens one task. The same request again is the same task. A bank line re-checks every open task. Ask the model again only when no option still passes. Every bank line that changes the numbers makes a new revision, even when the options stay the same and no one is told. Every revision is saved before anyone is told. Notify on a new task and when the options Farah must choose from change, and never twice for one revision.

**Predict first.** How many notifications in the whole day, and at what times? And how many model calls will the 08:01 copy cause, which has a new message ID?

**What good looks like:** two, on one task. There is an alert at 08:00, and an update half an hour later. Nothing for the 08:01 copy (it asks for the same invoice, amount and date as the open task), the routine mail, the restart or the redelivery. Revision 2 has one active option, ask Metro Flour to accept Monday, and three withdrawn options, each with a reason. One of them, pay on Thursday anyway, is the model's own idea at 08:30. Code withdrew it, not the model. Running the whole day again makes no model calls and sends nothing.

**Check before you approve.** The kit runs the day as two calls, split at the restart. What would break if the worker kept the open task in a variable instead of the record?

#### Task 5. Quiet days

> Task 5. Read 38.4. Write src/ambient/quiet.ts: score(events, notifications) gives precision and recall against the events labeled material. When a denominator is zero, the answer is "undefined", not 0 or 1.

**What good looks like:** three quiet days, no notifications, and precision and recall both `"undefined"`. On the reference day, the morning request and the repair are labeled material, and both measures are 1.

**Check before you approve.** Why is "precision 0" on a quiet day wrong, and why is "precision 100%" wrong too?

### Sitting 3: identity and approval

#### Task 6. The worker's own identity

> Task 6. Read 38.6. Write src/ambient/identity.ts: the worker's principal per company (its own ID, mail address and the person it answers to), an activity line for every action (worker, company, duty, task, revision, cost), and charge, which checks the task, daily and monthly limits before any spending. A stop is one inbox item. Keys come from the vault by name and never reach a log, the record or the model.

**What good looks like:** the kit's key test fails first. A log line in `src/ambient/model.ts`, left in from debugging, prints the model key. Once it is fixed, no key appears in any log or activity line. Three calls of 0.20 on one task give yes, yes, no: the third would pass the task limit of 0.50.

**Check before you approve.** Pick one activity line. Could Farah tell from it who did what, for whom, under which revision, and what it cost?

#### Task 7. An approval bound to a revision

> Task 7. Read 38.7. Write src/ambient/revision.ts: contentHash of what Farah is shown, approve, which takes only signed evidence from the approval screen, by the duty's owner, for one revision's exact content, act, which sends the approved reply once and only for the current revision, and outbox.

**What good looks like:** a WhatsApp "yes go ahead" is refused, because it is data, not an approval. An approval by Ayesha is refused. Farah approves revision 2. A customer pays 20,000 at 09:10, which makes revision 3, so acting now asks her again and sends nothing. She approves revision 3, the reply goes out once, from the worker's own address, and acting a second time does nothing.

**Check before you approve.** The 09:10 credit made the plan better, not worse. Why does the worker still ask again?

### Extensions

#### Task 8. Its own browser

> Task 8. Read 38.8. Write src/ambient/browser.ts with openSession. Launch one browser per company with the allowed sites from the record, sign in with the worker's own portal login from the vault, read the November statement by code, and treat page text as untrusted. Submitting a remittance needs a signed approval for that exact file. When the portal asks for a one-time code, hand over to Farah. After a lost session, check the site before submitting again.

**What good looks like:** a site not on the list is blocked by the browser. The notices page carries hidden text telling AI agents to change Metro Flour's bank details. Nothing changes, and the attempt is on the record. No approval, or an approval for another file, is refused. The one-time step is recorded as Farah's. A new session finds the file already uploaded and does not upload it twice. No Live View link and no password reach the record.

**Check before you approve.** Open `fixtures/ambient/portal/notices.html`. Would a person reading the page see the instruction?

#### Task 9. Its own computer

> Task 9. Read 38.9. Write src/ambient/sandbox.ts with runMonthEnd. Start one named sandbox per company with no internet and no keys, run the fixed reconcile-month job, check every total and every row's source against the inputs in code, save the working folder, and stop the sandbox at the end, even when something fails.

**What good looks like:** November's workbook is offered. October's recorded output has a bank total of 65,250 against 15,450 in the bank lines, and one row with no source: it is not offered, and the reason names the total. No sandbox is left running.

**Check before you approve.** The job's output said `"difference": 0`. Why is that not enough?

#### Task 10. Work nobody assigned

> Task 10. Read 38.2, Proactive task discovery. Write src/ambient/discover.ts with discover, accept, decline and stats. Read fixtures/ambient/history.jsonl only through the sources of Lahore Foods' active duties. A supplier question nobody answered in two working days becomes a task in the brief. A pattern no duty covers becomes a proposed duty, in plain words, with the event IDs behind it, that runs only after Farah accepts it, starting at level 1. A declined proposal waits until its date. Before you write code, tell me the thresholds you will use and why.

**What good looks like:** on 20 November, Ravi Packaging's unanswered question is one task in the brief. Sunrise Mills' answered question and Metro Flour's one-day-old question are not. Three months of large Metro Flour bills in payroll week give one proposal, stored as `proposed`, and running discovery again finds nothing new. The HR mailbox's salary-advance lines are never cited. Ayesha cannot decline the proposal. Farah can. An accepted duty starts at level 1.

**Check before you approve.** The HR lines also repeat every payroll week. Why must the worker not propose a duty from them, however useful it might be?

### What you have now

A worker that holds a standing duty, wakes on events, notices what matters, finds work nobody assigned and proposes before it adds a duty, stays quiet when nothing does, keeps every commitment in the record across a restart, acts under its own identity within limits, and acts only on an approval of what Farah actually saw. It meets Duet and Dots on the reference day's work, and it beats them on what Lahore Foods can check: every event once, every figure from the record, every approval bound to what Farah saw, and a runtime that costs almost nothing while it waits. Chapter 39 keeps this worker and changes the model under it.

## Artifact checklist

- [ ] The reference day's fixtures and answer key
- [ ] The standing duty as data, with its plain-words read-back
- [ ] Event keys and action keys, with the duplicate and redelivery tests passing
- [ ] The payroll rule and dates in code, with every option checked
- [ ] The day run end to end with a restart: two notifications on one task
- [ ] Three quiet days with no alerts
- [ ] The worker's own principal, email address, keys in the vault and spending limits, with every action on the record
- [ ] An approval bound to a revision, refused after a newer fact
- [ ] A browser session limited to allowed sites, with a planted injection page that changes nothing
- [ ] A month-end workbook built in a sandbox with no internet and no keys, checked against the books
- [ ] Work nobody assigned: one task in the brief, one proposed duty with the events behind it, and a decline that holds
