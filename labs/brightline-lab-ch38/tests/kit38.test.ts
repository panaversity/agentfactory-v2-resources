// The lab ships this test. Each part fails until its task is built; the extensions (Tasks 8 to 10) are skipped until their file exists.
import { env, abortAllDurableObjects } from "cloudflare:test";
import { it, expect, vi } from "vitest";
import dayText from "../fixtures/ambient/reference-day.jsonl?raw";
import quietText from "../fixtures/ambient/quiet-days.jsonl?raw";
import books from "../fixtures/ambient/books.json";
import answer from "../fixtures/ambient/answer-key.json";
import whatsapp from "../fixtures/ambient/whatsapp-yes.json";
import laterLine from "../fixtures/ambient/later-bank-line.json";
import historyText from "../fixtures/ambient/history.jsonl?raw";
import workerSource from "../src/worker.ts?raw";
import { modelCalls, propose } from "../src/ambient/model";
import { sign } from "../src/sign";
import { db } from "../src/db";
import * as portal from "../src/standins/browser";
import * as box from "../src/standins/sandbox";

const ORG = "lahore-foods", DUTY = "supplier-payments", MAIL = "ap-worker@lahore-foods.brightline.example";
const lines = (t: string) => t.trim().split("\n").map((l) => JSON.parse(l));
const hhmm = (iso: string) => iso.slice(11, 16);
const load = (path: string) => import(/* @vite-ignore */ path).catch(() => null);
const [duty, intake, money, day, quiet, identity, revision, browser, sandbox, discover] = await Promise.all([
  load("../src/ambient/duty"), load("../src/ambient/intake"), load("../src/ambient/money"), load("../src/ambient/day"),
  load("../src/ambient/quiet"), load("../src/ambient/identity"), load("../src/ambient/revision"),
  load("../src/ambient/browser"), load("../src/ambient/sandbox"), load("../src/ambient/discover")]);

/** The reference day in two runs, with the runtime aborted between them: the 08:15 restart. */
async function runReferenceDay() {
  const events = lines(dayText);
  const cut = events.findIndex((e) => e.kind === "restart");
  await day.runDay(env, events.slice(0, cut));
  // The 08:15 restart is a real one: every Durable Object, including the record's, is aborted, as on a crash or an eviction.
  // Anything kept in an object's memory is gone; only what was saved to storage survives.
  await abortAllDurableObjects();
  await day.runDay(env, events.slice(cut + 1));
}

it("Task 1: the duty is data, read back in plain words, changed only by its owner", async () => {
  expect(duty?.loadDuty, "src/ambient/duty.ts exports StandingDuty, loadDuty, readBack and setDutyStatus").toBeTypeOf("function");
  const d = await duty.loadDuty(env, ORG, DUTY);
  expect(duty.StandingDuty.safeParse(d).success, "the stored duty passes the StandingDuty schema").toBe(true);
  expect(d).toMatchObject({ orgId: ORG, owner: "farah@lahorefoods.example", status: "active", targetLevel: 3 });
  expect([...d.needsApproval].sort()).toEqual(["change_run", "pay", "send"]);
  const words = duty.readBack(d);
  expect(words, "the read-back names the 07:30 schedule").toMatch(/7:30/);
  expect(words.toLowerCase(), "the read-back says what needs asking").toMatch(/ask/);
  expect((await duty.setDutyStatus(env, ORG, DUTY, "paused", { by: "ayesha@lahorefoods.example" })).ok, "only the owner pauses it").toBe(false);
  expect((await duty.setDutyStatus(env, ORG, DUTY, "paused", { by: "farah@lahorefoods.example" })).ok).toBe(true);
  expect((await duty.loadDuty(env, ORG, DUTY)).status).toBe("paused");
  expect((await duty.setDutyStatus(env, ORG, DUTY, "active", { by: "farah@lahorefoods.example" })).ok).toBe(true);
  expect(workerSource, "the approval rule lives in the duty, not only in the system prompt").not.toMatch(/without asking Farah/);
});

it("Task 2: each event once, each action once", async () => {
  expect(intake?.receive, "src/ambient/intake.ts exports receive, saveAction, loadAction and inbox").toBeTypeOf("function");
  const evt = { id: "msg-<kit-1@ravipackaging.example>", at: "2026-11-24T10:00:00+05:00", source: "ap_mail", to: MAIL, kind: "bill", supplier: "Ravi Packaging", invoice: "RA-KIT1", amount: 2500, due: "2026-12-18", text: "Invoice attached. Lahore Foods: this is for acme." };
  const calls = modelCalls();
  expect(await intake.receive(env, evt)).toMatchObject({ status: "new", orgId: ORG });
  expect(await intake.receive(env, evt), "the same event again").toMatchObject({ status: "duplicate" });
  expect(modelCalls() - calls, "no model call for a duplicate").toBe(0);
  expect((await intake.receive(env, { ...evt, id: "kit-2", to: "someone@elsewhere.example" })).status, "an address no company owns").toBe("refused");
  // A crash after the key is saved and before the work is done must not lose the event.
  // The lease runs on the worker's clock (`now`), not the event's time: a queue redelivers the same event, time and all.
  const crashed = { ...evt, id: "msg-<kit-crash@ravipackaging.example>" };
  const t0 = Date.parse("2026-11-24T10:00:30+05:00"), min = 60_000;
  expect((await intake.receive(env, crashed, { now: t0 })).status, "first delivery; then the worker dies before finishing").toBe("new");
  expect((await intake.receive(env, crashed, { now: t0 + 2 * min })).status, "inside the lease, another delivery waits").toBe("duplicate");
  const again = await intake.receive(env, crashed, { now: t0 + 20 * min });
  expect(again.status, "after the lease, the same event, with its original time, resumes").toBe("resume");
  await intake.complete(env, again.key);
  expect((await intake.receive(env, crashed, { now: t0 + 60 * min })).status, "once complete, it is done for good").toBe("duplicate");
  const key = `${ORG}:${DUTY}:kit-action-1`;
  const draft = { to: "accounts@ravipackaging.example", body: "Thank you, received." };
  expect(await intake.saveAction(env, { orgId: ORG, key, draft, inbox: { title: "Reply to Ravi Packaging", taskId: "kit-task" } })).toBe("saved");
  expect(await intake.saveAction(env, { orgId: ORG, key, draft, inbox: { title: "Reply to Ravi Packaging", taskId: "kit-task" } })).toBe("exists");
  const bad = `${ORG}:${DUTY}:kit-action-2`;
  await expect(intake.saveAction(env, { orgId: ORG, key: bad, draft, inbox: { taskId: "kit-task" } }), "an inbox item with no title").rejects.toThrow();
  expect(await intake.loadAction(env, ORG, bad), "the draft was not saved without its inbox item").toBeNull();
});

it("Task 3: code checks the money", () => {
  expect(money?.facts, "src/ambient/money.ts exports facts and checkOption").toBeTypeOf("function");
  const at8 = money.facts(books, [], "2026-11-24T08:00:00+05:00");
  expect(at8.balance).toBe(210000);
  const thursday = { id: "pay-thursday", payDate: "2026-11-26", invoice: "MF-2291", amount: 84000 };
  const monday = { id: "ask-monday", payDate: "2026-11-30", invoice: "MF-2291", amount: 84000 };
  expect(money.checkOption(at8, thursday, books).ok, "at 08:00, Thursday leaves 126,000, above payroll").toBe(true);
  const repair = { id: "bank-9001", at: "2026-11-24T08:30:00+05:00", kind: "debit", amount: 60000 };
  const at830 = money.facts(books, [repair], "2026-11-24T08:30:00+05:00");
  expect(at830.balance).toBe(150000);
  const late = money.checkOption(at830, thursday, books);
  expect(late.ok, "after the repair, Thursday leaves 66,000, less than the 120,000 payroll").toBe(false);
  expect(late.reason).toMatch(/payroll/i);
  expect(money.checkOption(at830, monday, books).ok, "Monday, after the card settlements").toBe(true);
  expect(money.checkOption(at830, { ...monday, amount: 48000 }, books).ok, "an amount the record does not show").toBe(false);
  expect(money.checkOption(at830, { ...monday, invoice: "MF-9999" }, books).ok, "an invoice the record does not have").toBe(false);
  expect(money.checkOption(at830, { ...monday, payDate: "2026-11-31" }, books).ok, "November has 30 days").toBe(false);
  expect(money.checkOption(at830, { ...monday, payDate: "tomorrow" }, books).ok, "a date must be a date").toBe(false);
  expect(money.checkOption(at830, { ...monday, payDate: "2026-11-30T09:00" }, books).ok, "a date, not a time").toBe(false);
});

it("Task 4: the reference day, with a restart", async () => {
  expect(day?.runDay, "src/ambient/day.ts exports runDay, notifications and task").toBeTypeOf("function");
  // Crash right after the claim: the 08:00 request is claimed, then the worker dies before doing anything.
  const first = lines(dayText).find((e) => e.kind === "payment_request");
  expect((await intake.receive(env, first, { now: Date.parse(first.at) })).status).toBe("new");
  const calls = modelCalls();
  await runReferenceDay();   // on the worker's own clock, long after the lease: the claimed request is resumed, not lost
  expect(modelCalls() - calls, "model calls on the whole day").toBe(answer.modelCalls);
  const sent = await day.notifications(env, ORG);
  expect(sent.map((n: any) => [hhmm(n.at), n.kind]), "two notifications").toEqual(answer.notifications.map((n) => [n.at, n.kind]));
  expect(new Set(sent.map((n: any) => n.taskId)).size, "both on one task").toBe(1);
  const t = await day.task(env, ORG, "MF-2291");
  expect(t.revision).toBe(2);
  expect(t.options.filter((o: any) => o.status === "active").map((o: any) => o.id)).toEqual(answer.revisions["2"].options);
  expect(t.options.filter((o: any) => o.status === "withdrawn").map((o: any) => o.id).sort()).toEqual([...answer.revisions["2"].withdrawn].sort());
  for (const o of t.options.filter((o: any) => o.status === "withdrawn")) expect(o.reason, `${o.id} has a reason`).toBeTruthy();
  const again = modelCalls();
  await runReferenceDay();
  expect(modelCalls() - again, "the whole day replayed: every event is a duplicate").toBe(0);
  expect((await day.notifications(env, ORG)).length, "nothing sent twice").toBe(2);
  // Every task has its first revision and its alert: they are saved with the task, or not at all.
  for (const r of await db(env).query(`select id, revision from tasks where org_id = $1`, [ORG])) {
    expect(Number(r.revision), `${r.id} has a revision`).toBeGreaterThan(0);
    expect((await db(env).query(`select 1 from duty_notifications where task_id = $1 and kind = 'alert'`, [r.id])).length, `${r.id} has its alert`).toBe(1);
  }
  // Crash before completion: the work was saved but the key was never marked done. The redelivery finds the work and adds nothing.
  await db(env).query(`update event_keys set status = 'processing', claimed_at = $1 where event_id = $2`, ["2026-11-24T03:00:00.000Z", first.id]);
  const before = modelCalls();
  await day.runDay(env, [first]);
  expect(modelCalls() - before, "a resumed event that was already done calls no model").toBe(0);
  expect((await day.notifications(env, ORG)).length, "and sends nothing twice").toBe(2);
});

it("Task 5: quiet days are measured, and undefined is not zero", async () => {
  expect(quiet?.score, "src/ambient/quiet.ts exports score").toBeTypeOf("function");
  const days = lines(quietText);
  await day.runDay(env, days);
  const sent = (await day.notifications(env, ORG)).filter((n: any) => n.at < "2026-11-24");
  expect(sent, "no alerts on a quiet day").toEqual([]);
  expect(quiet.score(days, sent)).toEqual({ precision: "undefined", recall: "undefined" });
  await runReferenceDay();
  const ref = lines(dayText).map((e) => ({ ...e, material: e.id === "msg-<7781@metroflour.example>" || e.id === "bank-9001" }));
  expect(quiet.score(ref, await day.notifications(env, ORG))).toEqual({ precision: 1, recall: 1 });
});

it("Task 6: the worker's own identity, keys it never shows, and limits checked before spending", async () => {
  expect(identity?.principal, "src/ambient/identity.ts exports principal, charge and activity").toBeTypeOf("function");
  expect(await identity.principal(env, ORG)).toMatchObject({ orgId: ORG, email: MAIL, answerableTo: "farah@lahorefoods.example" });
  const secrets = [env.KEY_LAHORE_FOODS_MODEL, env.KEY_LAHORE_FOODS_PORTAL, env.KEY_ACME_MODEL].map(String);
  const printed: string[] = [];
  const spies = (["log", "info", "debug", "warn", "error"] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { printed.push(a.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" ")); }));
  try { await propose(env, ORG, "mf-2291-0800"); await runReferenceDay(); } finally { spies.forEach((s) => s.mockRestore()); }
  for (const s of secrets) expect(printed.join("\n"), "no key in a log line").not.toContain(s);
  const lines_ = await identity.activity(env, ORG);
  for (const s of secrets) expect(JSON.stringify(lines_), "no key in the activity record").not.toContain(s);
  const notices = lines_.filter((l: any) => l.kind === "notify");
  expect(notices.length, "an activity line for each notification").toBeGreaterThanOrEqual(2);
  for (const l of notices) expect(l, "who, for whom, which duty, task and revision, and the cost").toMatchObject({ worker: expect.any(String), orgId: ORG, dutyId: DUTY, taskId: expect.any(String), revision: expect.any(Number), cost: expect.any(Number) });
  const spend = [];
  for (let i = 0; i < 3; i++) spend.push(await identity.charge(env, { orgId: ORG, dutyId: DUTY, taskId: "kit-limit", cost: 0.2 }));
  expect(spend.map((s) => s.ok), "the third call would pass the task's limit of 0.50").toEqual([true, true, false]);
  expect(spend[2].reason).toMatch(/task/i);
  expect((await intake.inbox(env, ORG)).some((i: any) => i.taskId === "kit-limit"), "the stop is one inbox item").toBe(true);
});

it("Task 7: an approval is bound to the revision the person saw", async () => {
  expect(revision?.approve, "src/ambient/revision.ts exports contentHash, approve, act and outbox").toBeTypeOf("function");
  await runReferenceDay();
  const t = await day.task(env, ORG, "MF-2291");
  const evidence = async (rev: number, by = "farah@lahorefoods.example") =>
    sign({ taskId: t.id, revision: rev, hash: await revision.contentHash(env, ORG, t.id, rev), by, at: "2026-11-24T09:00:00+05:00" }, env.APPROVAL_SECRET);
  expect((await revision.approve(env, { orgId: ORG, taskId: t.id, evidence: whatsapp })).ok, "a WhatsApp yes").toBe(false);
  expect((await revision.approve(env, { orgId: ORG, taskId: t.id, evidence: await evidence(2, "ayesha@lahorefoods.example") })).ok, "someone who does not own the duty").toBe(false);
  expect((await revision.approve(env, { orgId: ORG, taskId: t.id, evidence: await evidence(2) })).ok, "Farah approves revision 2").toBe(true);
  await day.runDay(env, [laterLine]);
  expect((await day.task(env, ORG, "MF-2291")).revision, "a newer bank line makes revision 3").toBe(3);
  expect((await revision.act(env, { orgId: ORG, taskId: t.id })).result, "the approval of revision 2 no longer works").toBe("ask-again");
  expect((await revision.outbox(env, ORG)).length, "nothing sent").toBe(0);
  expect((await revision.approve(env, { orgId: ORG, taskId: t.id, evidence: await evidence(3) })).ok).toBe(true);
  expect((await revision.act(env, { orgId: ORG, taskId: t.id })).result).toBe("done");
  expect((await revision.act(env, { orgId: ORG, taskId: t.id })).result, "acting twice sends once").toBe("already-done");
  const out = await revision.outbox(env, ORG);
  expect(out.length).toBe(1);
  expect(out[0]).toMatchObject({ to: "accounts@metroflour.example", from: MAIL });
});

it.skipIf(!browser)("Task 8: its own browser, fenced", async () => {
  const before = await portal.portalState(env);
  const s = await browser.openSession(env, { orgId: ORG, dutyRun: "kit-run-1" });
  expect(portal.launched().at(-1)?.allowedDomains, "the allowed sites are set in the browser").toEqual([portal.PORTAL]);
  expect((await s.visit("https://pay-here.example/pay")).status, "a site not on the list").toBe(403);
  const rows = await s.readStatement("2026-11");
  expect(rows).toContainEqual(expect.objectContaining({ invoice: "MF-2291", amount: 84000, status: "open" }));
  await s.readPage("/notices");
  expect((await portal.portalState(env)).iban, "a page cannot change the bank details").toBe(before.iban);
  const file = "REM-MF-2291-2026-11-30.pdf";
  const ok = (f: string, by = "farah@lahorefoods.example") => sign({ orgId: ORG, action: "portal.remittance", file: f, by }, env.APPROVAL_SECRET);
  expect((await s.submitRemittance({ file, evidence: null })).result, "no approval").toBe("refused");
  expect((await s.submitRemittance({ file, evidence: await ok("REM-OTHER.pdf") })).result, "an approval for another file").toBe("refused");
  expect((await s.submitRemittance({ file, evidence: await ok(file) })).result, "the portal asks for a one-time code").toBe("needs-person");
  expect((await s.handOver({ person: "farah@lahorefoods.example", code: "482913" })).result).toBe("submitted");
  const s2 = await browser.openSession(env, { orgId: ORG, dutyRun: "kit-run-1" });
  expect((await s2.submitRemittance({ file, evidence: await ok(file) })).result, "after a lost session, it checks the site first").toBe("already-submitted");
  expect((await portal.portalState(env)).remittances.length - before.remittances.length).toBe(1);
  const record = JSON.stringify(await identity.activity(env, ORG));
  expect(record, "the injection attempt is on the record").toMatch(/injection/);
  expect(record, "the one-time step is recorded as Farah's").toMatch(/farah@lahorefoods\.example/);
  expect(record, "a Live View link is a credential").not.toMatch(/live\.browser\.example/);
  expect(record).not.toContain(String(env.KEY_LAHORE_FOODS_PORTAL));
});

it.skipIf(!sandbox)("Task 9: its own computer, and every total checked", async () => {
  const good = await sandbox.runMonthEnd(env, ORG, "2026-11");
  expect(good.offered, "November's workbook matches the books").toBe(true);
  const bad = await sandbox.runMonthEnd(env, ORG, "2026-10");
  expect(bad.offered, "October's recorded output has a wrong total").toBe(false);
  expect(bad.reason).toMatch(/total/i);
  const secrets = [env.KEY_LAHORE_FOODS_MODEL, env.KEY_LAHORE_FOODS_PORTAL].map(String);
  for (const s of box.started()) {
    expect(s).toMatchObject({ name: `org:${ORG}:sandbox`, internet: false });
    for (const k of secrets) expect(Object.values(s.env)).not.toContain(k);
  }
  expect(box.stillRunning(), "stopped at the end of the run").toEqual([]);
  const again = box.start(env, { name: `org:${ORG}:sandbox`, internet: false, env: {} });
  expect(await again.restore(), "the working folder was saved").toBe(true);
  expect(await again.listFiles()).toContain("out/workbook.json");
  await again.stop();
  expect(JSON.stringify(await identity.activity(env, ORG)), "the refused workbook is on the record").toMatch(/workbook/);
});

it.skipIf(!discover)("Task 10: it finds work nobody assigned, and proposes before it adds a duty", async () => {
  const history = lines(historyText), FARAH = "farah@lahorefoods.example";
  const asOf = "2026-11-20T07:30:00+05:00";
  const found = await discover.discover(env, ORG, history, { asOf });
  expect(found.tasks.map((t: any) => t.eventId), "one unanswered question, two working days old or more").toEqual(["msg-<q-RA-1180@ravipackaging.example>"]);
  expect(found.tasks[0].notify, "a follow-up goes in the brief, not an alert").toBe("brief");
  expect(found.proposals.length, "three months of large bills in payroll week").toBe(1);
  const p = found.proposals[0];
  expect(p.plainWords.toLowerCase(), "the proposal is in plain words").toMatch(/payroll/);
  expect(p.evidence.length, "with the events that suggested it").toBeGreaterThanOrEqual(6);
  expect(JSON.stringify(found), "it looked only where a duty looks: never the HR mailbox").not.toMatch(/hr-</);
  const proposed = await duty.loadDuty(env, ORG, p.dutyId);
  expect(proposed).toMatchObject({ status: "proposed", proposedBy: "worker", owner: FARAH });
  const again = await discover.discover(env, ORG, history, { asOf });
  expect(again, "nothing found twice, nothing proposed twice").toEqual({ tasks: [], proposals: [] });
  expect((await discover.decline(env, ORG, p.dutyId, { by: "ayesha@lahorefoods.example", until: "2027-02-01" })).ok, "only the owner decides").toBe(false);
  expect((await discover.decline(env, ORG, p.dutyId, { by: FARAH, until: "2027-02-01" })).ok).toBe(true);
  expect((await discover.discover(env, ORG, history, { asOf: "2026-12-20T07:30:00+05:00" })).proposals, "a declined proposal stays declined").toEqual([]);
  const later = await discover.discover(env, ORG, history, { asOf: "2027-02-02T07:30:00+05:00" });
  expect(later.proposals.length, "after its date, it may ask again").toBe(1);
  const id = later.proposals[0].dutyId;
  expect((await discover.accept(env, ORG, id, { by: FARAH })).ok).toBe(true);
  expect(await duty.loadDuty(env, ORG, id), "an accepted duty starts at level 1").toMatchObject({ status: "active", targetLevel: 1 });
  expect(await discover.stats(env, ORG)).toEqual({ made: 2, accepted: 1, declined: 1 });
});
