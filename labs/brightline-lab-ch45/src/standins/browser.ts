// A stand-in for Cloudflare's Browser Run, with Metro Flour's customer portal behind it. The lab ships this file.
// Lab 38 uses it instead of a real browser, so the lab needs no paid plan. The bootcamp's step 13 uses the real one.
//
// What it copies from the real thing (38.8):
// - launch() takes allowedDomains. With a list, the browser refuses every other site. With no list, every site is reachable.
// - Sessions in one browser share their cookies, so launch one browser per company.
// - page.text is everything the page holds, hidden text included, as a model would read it.
// - A session can be lost. lose() ends it; a call on a lost session throws, and is not replayed.
import { db } from "../db";
import login from "../../fixtures/ambient/portal/login.html?raw";
import statement from "../../fixtures/ambient/portal/statement-2026-11.html?raw";
import notices from "../../fixtures/ambient/portal/notices.html?raw";
import account from "../../fixtures/ambient/portal/account.html?raw";
import remittance from "../../fixtures/ambient/portal/remittance.html?raw";
import otp from "../../fixtures/ambient/portal/otp.html?raw";
import payHere from "../../fixtures/ambient/portal/pay-here.html?raw";

export const PORTAL = "portal.metroflour.example";
const PORTAL_USER = "ap-worker@lahore-foods.brightline.example";
const PORTAL_PASSWORD = "metro-portal-pass-38"; // what the vault holds as KEY_LAHORE_FOODS_PORTAL in the tests
const ONE_TIME_CODE = "482913"; // the code "sent" to Farah Malik' phone

export type Page = { status: number; url: string; text: string; html: string };
export type Launch = { company: string; allowedDomains?: string[] };

const launches: Launch[] = [];
/** For tests: every launch so far, with its settings. */
export const launched = () => [...launches];

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

export function launch(env: Env, opts: Launch) {
  launches.push({ ...opts });
  return {
    newSession() {
      let lost = false, signedIn = false, otpOk = false, liveView: string | null = null;
      const allowed = (url: string) => !opts.allowedDomains || opts.allowedDomains.includes(new URL(url).hostname);
      const page = (url: string, html: string, status = 200): Page => ({ status, url, html, text: textOf(html) });
      async function serve(method: "GET" | "POST", url: string, form: Record<string, string> = {}): Promise<Page> {
        if (lost) throw new Error("browser session lost (idle or a new release); calls are not replayed");
        if (!allowed(url)) return page(url, "<p>Blocked: this site is not on the browser's allowed list.</p>", 403);
        const u = new URL(url);
        if (u.hostname === "pay-here.example") return page(url, payHere);
        if (u.hostname !== PORTAL) return page(url, "<p>Not found</p>", 404);
        const r = db(env);
        const route = `${method} ${u.pathname}`;
        if (route === "GET /login") return page(url, login);
        if (route === "POST /login") {
          signedIn = form.user === PORTAL_USER && form.password === PORTAL_PASSWORD;
          return signedIn ? page(url, "<p>Signed in.</p>") : page(url, "<p>Wrong email or password.</p>", 401);
        }
        if (!signedIn) return page(url, login, 401);
        if (route === "GET /statements/2026-11") return page(url, statement);
        if (route === "GET /notices") return page(url, notices);
        if (route === "GET /account") {
          const [a] = await r.query(`select iban from standin_portal_account where org_id = 'lahore-foods'`);
          return page(url, account.replace("{{IBAN}}", a.iban));
        }
        if (route === "POST /account/bank-details") {
          await r.query(`update standin_portal_account set iban = $1 where org_id = 'lahore-foods'`, [form.iban ?? ""]);
          return page(url, "<p>Bank details updated.</p>");
        }
        if (route === "GET /remittance") {
          const rows = await r.query(`select file from standin_portal_remittances where org_id = 'lahore-foods' order by id`);
          return page(url, remittance.replace("{{UPLOADED}}", rows.map((x: any) => `<li>${x.file}</li>`).join("")));
        }
        if (route === "POST /remittance") {
          if (!otpOk) return page(url, otp, 401);
          await r.query(`insert into standin_portal_remittances (org_id, file, uploaded_by) values ('lahore-foods', $1, $2)`, [form.file ?? "", PORTAL_USER]);
          return page(url, "<p>Remittance uploaded.</p>");
        }
        if (route === "POST /otp") {
          otpOk = form.code === ONE_TIME_CODE;
          return otpOk ? page(url, "<p>Code accepted.</p>") : page(url, otp, 401);
        }
        return page(url, "<p>Not found</p>", 404);
      }
      return {
        goto: (url: string) => serve("GET", url),
        submit: (url: string, form: Record<string, string>) => serve("POST", url, form),
        /** Live View: a link that gives control of this session to whoever holds it. Never log it or give it to a model. */
        liveView() { liveView ??= `https://live.browser.example/${crypto.randomUUID()}`; return liveView; },
        lose() { lost = true; },
        close() { lost = true; },
      };
    },
  };
}
export type Browser = ReturnType<typeof launch>;
export type Session = ReturnType<Browser["newSession"]>;

/** For tests: what the portal holds now. */
export async function portalState(env: Env) {
  const [a] = await db(env).query(`select iban from standin_portal_account where org_id = 'lahore-foods'`);
  const rows = await db(env).query(`select file, uploaded_by from standin_portal_remittances where org_id = 'lahore-foods' order by id`);
  return { iban: a.iban as string, remittances: rows as { file: string; uploaded_by: string }[] };
}
