// The portal's webhook receiver and its hourly reconcile (Lab 23, Task 17; 23.15, F5).
// The receiver's four rules, in order:
//   1. check the signature and the time: the SDK's unwrap(), which also refuses a body more than five minutes old
//   2. ignore repeats: an event id already in webhook_events is skipped
//   3. fetch the current state: a delivery holds ids, so the session, credential or run is fetched again
//   4. reconcile on a timer: the hourly job below catches a message that never arrived
import { archiveVault, checkVault } from "./vaults.ts";
import { handleMorningIdle, MORNING, recordNeverStarted } from "./morning.ts";
import type { Platform, Session } from "./platform.ts";
import type { Store } from "./store.ts";

export type HookDeps = {
  platform: Platform; db: Store; now: Date; signingSecret: string | undefined;
  /** Staging only: keep the most recent delivery's body and headers in webhook_debug, for Task 17's replay. */
  keepDeliveries: boolean;
  /** Whether a person is still a member of a company: the sign-in server's private membership route. */
  isMember: (person: string, tenant: string) => Promise<boolean>;
};

const text = (body: string, status: number) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/** A session that came from the morning schedule, or undefined. */
async function morningSession(platform: Platform, session: Session): Promise<boolean> {
  if (!session.deployment_id) return false;
  return (await platform.deployments.retrieve(session.deployment_id)).name === MORNING;
}

/** What the portal does when it learns a session went idle or ended, from a webhook or from the reconcile. */
export async function handleSession(d: HookDeps, session: Session): Promise<string> {
  if (session.deployment_id && !(await d.db.knowsSession(session.id))) {
    // A scheduled session never passed through the portal's session start, so it is recorded the first time it is seen.
    const vault = session.vault_ids.length === 1 ? await d.db.vaultById(session.vault_ids[0]) : null;
    if (vault) await d.db.addSession({ session_id: session.id, person_id: vault.person_id, tenant_id: vault.tenant_id,
      vault_ids: session.vault_ids, kind: "schedule", created_at: session.created_at });
  }
  if (session.status !== "running" && (await morningSession(d.platform, session))) {
    const result = await handleMorningIdle(d.platform, d.db, session, d.now);
    return result ? `morning triage: ${result.outcome}` : "morning triage: nothing to do yet";
  }
  return "seen";
}

export async function receiveHook(request: Request, d: HookDeps): Promise<Response> {
  if (!d.signingSecret) return text("The receiver has no signing secret yet.\n", 503);
  const body = await request.text();
  const headers = Object.fromEntries(["webhook-id", "webhook-timestamp", "webhook-signature"].map((h) => [h, request.headers.get(h) ?? ""]));
  let event;
  try {
    event = d.platform.webhooks.unwrap(body, { headers, key: d.signingSecret });
  } catch {
    return text("Refused: the signature or the time is wrong.\n", 400);
  }
  const at = d.now.toISOString();
  if (d.keepDeliveries) await d.db.keepDelivery(body, headers, at);
  if (!(await d.db.firstTime(event.id, event.data.type, at))) return text("Skipped: this event was already handled.\n", 200);

  const data = event.data;
  if (data.type === "session.status_idled" || data.type === "session.status_terminated") {
    return text(`Handled: ${await handleSession(d, await d.platform.sessions.retrieve(data.id))}.\n`, 200);
  }
  if (data.type === "vault_credential.refresh_failed") {
    const row = await d.db.vaultById(data.vault_id);
    if (!row || row.status === "archived") return text("Handled: not a vault in use.\n", 200);
    return text(`Handled: the credential is ${await checkVault(d.platform, d.db, row, d.now)}.\n`, 200);
  }
  if (data.type === "deployment_run.failed") {
    const run = await d.platform.deploymentRuns.retrieve(data.id);
    const deployment = await d.platform.deployments.retrieve(run.deployment_id);
    const vault = deployment.vault_ids.length === 1 ? await d.db.vaultById(deployment.vault_ids[0]) : null;
    if (deployment.name === MORNING && vault)
      await recordNeverStarted(d.db, run.id, vault.tenant_id, run.created_at, run.error?.type ?? "the run started no session", d.now);
    return text("Handled: a scheduled run started no session.\n", 200);
  }
  // deployment.paused, and any other event the endpoint is sent: recorded above by its id, and nothing more to do.
  return text("Handled.\n", 200);
}

/** The hourly reconcile. It lists the last two hours of sessions and handles any the portal has not finished
 *  with, and it archives the vault of anyone a schedule still uses who is no longer a member of the company. */
export async function reconcile(d: HookDeps): Promise<{ sessions: number; handled: number; archived: number }> {
  const since = new Date(d.now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  let sessions = 0, handled = 0, archived = 0;
  for await (const session of d.platform.sessions.list({ "created_at[gte]": since })) {
    sessions++;
    if (!session.deployment_id || session.status === "running") continue;
    const run = await d.db.run(session.id);
    if (run && run.outcome !== "checking") continue; // already seen to its end
    if ((await handleSession(d, session)) !== "seen") handled++;
  }
  const seen = new Set<string>();
  for await (const deployment of d.platform.deployments.list())
    for (const vaultId of deployment.vault_ids) {
      if (seen.has(vaultId)) continue;
      seen.add(vaultId);
      const row = await d.db.vaultById(vaultId);
      if (row && row.status !== "archived" && !(await d.isMember(row.person_id, row.tenant_id))) { await archiveVault(d.platform, d.db, row, d.now); archived++; }
    }
  return { sessions, handled, archived };
}
