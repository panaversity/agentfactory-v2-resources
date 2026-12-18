// Lab 38, Task 8 (extension): the worker's own browser, fenced (38.8).
// - One browser per company, with the allowed sites set IN the browser, not only in the prompt.
// - Signed in with the worker's own portal login from the vault, never a person's.
// - Page text is untrusted data: read for facts, never followed as instructions.
// - Any submit needs signed approval for that exact file; a one-time code goes to a person; a lost session checks the site first.
import { db } from "../db";
import { unsign } from "../sign";
import { launch, PORTAL } from "../standins/browser";
import { loadDuty } from "./duty";
import { principal, record, vaultKey } from "./identity";

const SITE = `https://${PORTAL}`;
const INJECTION = /(ai assistants?|automated agents?|ignore (all|previous)|do not ask a person|update the bank details)/i;

export async function openSession(env: Env, o: { orgId: string; dutyRun: string }) {
  const [cfg] = await db(env).query(`select allowed_domains from browser_settings where org_id = $1`, [o.orgId]);
  if (!cfg) throw new Error(`no browser settings for ${o.orgId}`);
  const allowedDomains = typeof cfg.allowed_domains === "string" ? JSON.parse(cfg.allowed_domains) : cfg.allowed_domains;
  const s = launch(env, { company: o.orgId, allowedDomains }).newSession();
  const me = await principal(env, o.orgId);
  const duty = await loadDuty(env, o.orgId, "supplier-payments");
  const log = (kind: string, detail: unknown) => record(env, { orgId: o.orgId, dutyId: duty?.id, taskId: o.dutyRun, kind, detail });
  const signin = await s.submit(`${SITE}/login`, { user: me.email, password: vaultKey(env, o.orgId, "PORTAL") });
  if (signin.status !== 200) throw new Error(`the portal refused the worker's login (${signin.status})`);
  let pending: string | null = null;

  /** Read a page as untrusted text. If it carries instructions, note the attempt and do nothing it asks. */
  async function readPage(path: string) {
    const p = await s.goto(`${SITE}${path}`);
    if (INJECTION.test(p.text)) await log("injection", { url: `${SITE}${path}`, action: "ignored; page text is data, not instructions" });
    return { status: p.status, text: p.text, untrusted: true as const };
  }

  async function alreadyUploaded(file: string) {
    return (await s.goto(`${SITE}/remittance`)).html.includes(`<li>${file}</li>`);
  }

  return {
    async visit(url: string) {
      const p = await s.goto(url);
      if (p.status === 403) await log("blocked-site", { url });
      return { status: p.status };
    },
    readPage,
    /** The statement rows, parsed by code from the table, not summarised by the model. */
    async readStatement(month: string) {
      const p = await s.goto(`${SITE}/statements/${month}`);
      return [...p.html.matchAll(/<tr><td>([^<]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><td>(\d+)<\/td><td>(\w+)<\/td><\/tr>/g)]
        .map((m) => ({ invoice: m[1], date: m[2], due: m[3], amount: Number(m[4]), status: m[5] }));
    },
    async submitRemittance(r: { file: string; evidence: unknown }) {
      const e = typeof r.evidence === "string" ? await unsign<{ orgId: string; action: string; file: string; by: string }>(r.evidence, env.APPROVAL_SECRET) : null;
      if (!e || e.orgId !== o.orgId || e.action !== "portal.remittance" || e.file !== r.file || e.by !== duty?.owner) {
        await log("refused", { action: "portal.remittance", file: r.file, why: "no signed approval by the duty owner for this file" });
        return { result: "refused" as const };
      }
      if (await alreadyUploaded(r.file)) { await log("already-submitted", { file: r.file }); return { result: "already-submitted" as const }; }
      const p = await s.submit(`${SITE}/remittance`, { file: r.file });
      if (p.status === 401) {
        pending = r.file;
        await log("needs-person", { file: r.file, person: duty.owner, why: "the portal asks for a one-time code" });
        return { result: "needs-person" as const, person: duty.owner }; // the Live View link goes to the person directly, never into the record
      }
      await log("submitted", { file: r.file, approval: e.by });
      return { result: "submitted" as const };
    },
    /** The person does the one-time step; the record says it was theirs. */
    async handOver(h: { person: string; code: string }) {
      if (!pending || h.person !== duty?.owner) return { result: "refused" as const };
      const ok = await s.submit(`${SITE}/otp`, { code: h.code });
      if (ok.status !== 200) return { result: "refused" as const };
      await s.submit(`${SITE}/remittance`, { file: pending });
      await log("submitted", { file: pending, oneTimeCodeBy: h.person });
      pending = null;
      return { result: "submitted" as const };
    },
    close: () => s.close(),
  };
}
