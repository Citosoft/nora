import type { TestContext } from "node:test";
import { createInboxService } from "@main/inbox/service";
import { openRuntimeSocket } from "@main/remote-runtimes/runtimeSocket";
import { createRemoteRuntimesService } from "@main/remote-runtimes/service";
import { createRuntimeConnector } from "@main/remote-runtimes/session";
import { startRuntimeServer } from "@main/remote-access/http/server";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import type { AccountSession } from "@main/types/account/session.types";
import type { AccountPlan } from "@shared/types/remote-access/plan.types";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { RemoteRuntimesView, RemoteTerminalUpdate } from "@shared/types/remote-access/remoteRuntimes.types";
import { RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { RealtimeSocket } from "@shared/types/remote-access/client/realtime.types";
import type { InboxLedger } from "@shared/types/inbox/inbox.types";
import { scheduleTimer } from "@shared/remote-access/client/webSocketFactory";
import { runtimeFixture } from "../remote-access/runtimeFixture";

export const directoryEntry = (installationId: string, name: string): RuntimeDirectoryEntry => ({ installationId, name, environment: "desktop",
  hostname: `${installationId}.remote.withnora.run`, tunnelId: "tunnel", registeredAt: "2026-12-01T00:00:00.000Z" });

/** A computer running the real runtime server on loopback, as Nora Relay would reach it. */
export async function remoteComputer(t: TestContext, installationId: string, name: string, workbench: Pick<RuntimeApiOptions, "files" | "terminals"> = {}) {
  const runtime = runtimeFixture(t);
  Object.assign(runtime.options, workbench);
  runtime.setTime(Date.now());
  const entry = directoryEntry(installationId, name);
  let ledger: InboxLedger | null = null;
  const inbox = createInboxService({ host: runtime.options.host, listWorkflowRuns: async () => [], workspaceForProject: () => null, connectors: () => [], alerts: () => [],
    ledger: { read: () => ledger, write: (next) => { ledger = next; } }, now: () => new Date().toISOString(),
    setTimeout(callback, delayMs) { const timer = setTimeout(callback, delayMs); return { cancel: () => clearTimeout(timer) }; } });
  const stopInbox = inbox.start();
  t.after(stopInbox);
  const start = (port: number | null) => startRuntimeServer({ ...runtime.options, inbox, port, hostname: () => entry.hostname });
  let server = await start(null);
  const { port } = server;
  t.after(() => server.close());
  return { ...runtime, inbox, entry, port, stop: () => server.close(), async restart() { server = await start(port); } };
}
type RemoteComputer = Awaited<ReturnType<typeof remoteComputer>>;

/** This computer, connected over real HTTP and WebSockets to the given ones. */
export function connectedDesktop(t: TestContext, computers: readonly RemoteComputer[]) {
  let session: AccountSession | null = { userId: "owner", sessionId: "desktop-session" };
  let listed = [directoryEntry("this-computer-0001", "This computer"), ...computers.map((computer) => computer.entry)];
  const requests: string[] = [];
  /** Pending re-list checks, which tests run by hand. */
  const relists: { work: () => void; delayMs: number }[] = [];
  const removed: string[] = [];
  let changesFail = false;
  let plan: AccountPlan = { plan: "free", maxRuntimes: 3, serverBots: { kind: "unlimited" }, upgradeUrl: null };
  const trialEndsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  let trialsStarted = 0;
  let ownName = "Desk";
  let listGate: Promise<void> = Promise.resolve();
  const views: RemoteRuntimesView[] = [];
  const portOf = (hostname: string): number => {
    const computer = computers.find((candidate) => candidate.entry.hostname === hostname);
    if (!computer) throw new Error("Unknown computer");
    return computer.port;
  };
  const terminalUpdates: RemoteTerminalUpdate[] = [];
  const sockets: RealtimeSocket[] = [];
  const openSocket: typeof openRuntimeSocket = (input, hostname, handlers) => {
    const url = new URL(input);
    const socket = openRuntimeSocket(`ws://127.0.0.1:${portOf(url.hostname)}${url.pathname}${url.search}`, hostname, handlers);
    if (url.pathname === RUNTIME_ROUTES.terminalStream) sockets.push(socket);
    return socket;
  };
  const service = createRemoteRuntimesService({
    openSocket, onTerminal: (update) => terminalUpdates.push(update),
    session: () => session, name: "Desk.local", ownIds: () => ["this-computer-0001"], registeredName: { read: () => ownName, adopt(name) { ownName = name; } }, now: Date.now,
    schedule(work, delayMs) {
      if (delayMs < 60_000) return scheduleTimer(work, delayMs);
      const entry = { work, delayMs };
      relists.push(entry);
      return () => { const index = relists.indexOf(entry); if (index >= 0) relists.splice(index, 1); };
    }, onChanged: (view) => views.push(view),
    control: { list: async () => { const answer = listed; await listGate; return answer; }, async rename(_session, id, name) {
      const entry = listed.find((candidate) => candidate.installationId === id);
      if (changesFail || !entry) throw new Error("fetch failed");
      const renamed = { ...entry, name };
      listed = listed.map((candidate) => candidate === entry ? renamed : candidate);
      return renamed;
    }, async remove(_session, id) {
      if (changesFail) throw new Error("fetch failed");
      removed.push(id); listed = listed.filter((entry) => entry.installationId !== id);
    }, plan: async () => plan, async startServerBotsTrial() {
      trialsStarted += 1;
      plan = { ...plan, serverBots: { kind: "trial", endsAt: trialEndsAt } };
      return plan;
    } },
    version: "9.0.0",
    servers: { async link(_session, target) { listed = [...listed, directoryEntry("linked-server-0001", target.destination)]; return "linked-server-0001"; },
      describe: async () => { throw new Error("Not used by this fixture"); }, unlink: async () => undefined, uninstall: async () => undefined, install: async () => ({ note: null }), addresses: { get: () => null, async set() {} } }, token: async () => "owner.token.signature",
    connect: createRuntimeConnector({ clientLabel: "Test desktop",
      fetch(input, init) {
        const url = new URL(input);
        requests.push(url.pathname);
        return fetch(`http://127.0.0.1:${portOf(url.hostname)}${url.pathname}${url.search}`, init);
      },
      openSocket })
  });
  t.after(() => service.shutdown());
  return { service, trialEndsAt, trialsStarted: () => trialsStarted, setPlan(next: Partial<AccountPlan>) { plan = { ...plan, ...next }; }, terminalUpdates, terminalSockets: sockets, relists, requests, views, removed, ownName: () => ownName, setOwnName(name: string) { ownName = name; }, failChanges(fails: boolean) { changesFail = fails; }, holdLists(gate: Promise<void>) { listGate = gate; }, setSession(next: AccountSession | null) { session = next; service.sessionChanged(); },
    setListed(next: RuntimeDirectoryEntry[]) { listed = next; } };
}

export async function until(check: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 8000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
