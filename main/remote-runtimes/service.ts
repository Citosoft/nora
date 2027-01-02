import type { RemoteRuntimesOptions, RemoteRuntimesService, RuntimeConnection } from "@main/types/remote-runtimes/service.types";
import type { AccountSession } from "@main/types/account/session.types";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { RemoteRuntimesView } from "@shared/types/remote-access/remoteRuntimes.types";
import { sameComputerName } from "./computerName";
import { computerOffers, connectionStatus, limitsBots, runtimeVersion } from "./connectionStatus";
import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import { createRemoteEndpoint } from "./endpoint";
import { createRemoteInbox } from "./inbox";
import { createRemoteTerminals } from "./terminals";
import type { PlanAccess } from "@shared/types/remote-access/client/serverBots.types";
import { createServerBots } from "@shared/remote-access/client/serverBots";
import { createServerSetup } from "./server-setup/setup";
import { serverUpdate } from "./server-setup/update";

const sameSession = (left: AccountSession | null, right: AccountSession): boolean => left?.userId === right.userId && left.sessionId === right.sessionId;

/** How often the account is checked for new and removed computers, and how soon after a check fails. */
const RELIST_MS = 15 * 60_000;
const RELIST_AFTER_ERROR_MS = 60_000;

/** Connections stay open in the background, so other computers can ask for the user, and end with the sign-in they were made under. */
export function createRemoteRuntimesService(options: RemoteRuntimesOptions): RemoteRuntimesService {
  const connections = new Map<string, RuntimeConnection>();
  let listing: { status: "idle" | "loading" | "ready" | "error"; message: string | null } = { status: "idle", message: null };
  let controller = new AbortController();
  let refreshing: Promise<RemoteRuntimesView> | null = null;
  let started = false;
  let disposed = false;
  let cancelRelist: (() => void) | null = null;
  const inboxListeners = new Set<() => void>();

  const view = (): RemoteRuntimesView => ({
    status: options.session() ? listing.status : "signed-out", message: listing.message,
    runtimes: [...connections.values()].map(({ entry, session }) => ({ runtimeId: entry.installationId, name: entry.name,
      environment: entry.environment, sharesName: sameComputerName(entry.name, options.name), connection: connectionStatus(entry, session.getSnapshot(), options.now()),
      canUninstall: entry.environment === "server" && options.servers.addresses.get(entry.installationId) !== null,
      offers: computerOffers(session.getSnapshot()),
      version: runtimeVersion(session.getSnapshot()),
      update: serverUpdate(entry, session.getSnapshot(), options.version, options.servers.addresses) })),
    serverStep: servers.step(),
    plan: serverBots.plan()
  });
  const inboxesChanged = (): void => { if (!disposed) for (const listener of [...inboxListeners]) listener(); };
  const notify = (): void => {
    if (disposed) return;
    options.onChanged(view());
    inboxesChanged();
  };
  const servers = createServerSetup({ ...options.servers, isListed: (runtimeId) => connections.has(runtimeId), onChanged: () => notify() });
  const serverBots = createServerBots({ onChanged: notify,
    servers: () => [...connections.values()].filter((connection) => limitsBots(connection, options.now())).map((connection) => connection.endpoint) });
  const planAccess = (account: AccountSession): PlanAccess => ({ plan: (signal) => options.control.plan(account, signal),
    startServerBotsTrial: (signal) => options.control.startServerBotsTrial(account, signal) });
  const applyPlan = (account: AccountSession): void => { void serverBots.apply(planAccess(account), controller.signal); };
  const disconnect = (runtimeId: string): void => {
    const connection = connections.get(runtimeId);
    if (!connection) return;
    connections.delete(runtimeId);
    connection.endpoint.dispose();
    connection.inbox.dispose();
    connection.terminals.dispose();
    connection.session.dispose();
  };
  const disconnectAll = (): void => {
    controller.abort();
    controller = new AbortController();
    refreshing = null;
    cancelRelist?.();
    cancelRelist = null;
    listing = { status: "idle", message: null };
    serverBots.forget();
    for (const runtimeId of [...connections.keys()]) disconnect(runtimeId);
  };
  const connect = (entry: RuntimeDirectoryEntry, account: AccountSession): void => {
    const current = connections.get(entry.installationId);
    if (current?.session.hostname === entry.hostname) {
      current.entry = entry;
      current.session.resume();
      return;
    }
    disconnect(entry.installationId);
    const session = options.connect({ installationId: entry.installationId, hostname: entry.hostname },
      async () => sameSession(options.session(), account) ? options.token(account) : null);
    const name = (): string => connections.get(entry.installationId)?.entry.name ?? entry.name;
    const endpoint = createRemoteEndpoint({ session, name, ...(entry.environment === "server" ? { onBotsChanged: () => applyPlan(account) } : {}) });
    const inbox = createRemoteInbox({ session, name, schedule: options.schedule, now: options.now, onChanged: inboxesChanged });
    const terminals = createRemoteTerminals({ session, openSocket: options.openSocket, schedule: options.schedule, now: options.now,
      onEvent: (terminalId, event) => { if (!disposed) options.onTerminal({ runtimeId: entry.installationId, terminalId, event }); } });
    const connection: RuntimeConnection = { entry, session, endpoint, inbox, terminals };
    connections.set(entry.installationId, connection);
    let limited = false;
    session.subscribe(() => {
      // Told each time it comes back, since the plan may have changed while it was away.
      const limitable = limitsBots(connection, options.now());
      if (limitable && !limited) applyPlan(account);
      limited = limitable;
      notify();
    });
    session.start();
  };
  const load = async (account: AccountSession, signal: AbortSignal, quiet: boolean): Promise<RemoteRuntimesView> => {
    cancelRelist?.();
    cancelRelist = null;
    if (!quiet) {
      listing = { status: "loading", message: null };
      notify();
    }
    void serverBots.refresh(planAccess(account), signal);
    const nameBefore = options.registeredName.read();
    try {
      const listed = await options.control.list(account, signal);
      if (signal.aborted) return view();
      const ownIds = options.ownIds();
      const own = new Set(ownIds);
      const registered = listed.find((entry) => entry.installationId === ownIds[0]);
      // A name changed here since the list was asked for is newer than the one in it.
      if (registered && nameBefore !== null && registered.name !== nameBefore && options.registeredName.read() === nameBefore) options.registeredName.adopt(registered.name);
      const others = listed.filter((entry) => !own.has(entry.installationId));
      const ids = new Set(others.map((entry) => entry.installationId));
      for (const runtimeId of [...connections.keys()]) if (!ids.has(runtimeId)) disconnect(runtimeId);
      for (const entry of others) connect(entry, account);
      listing = { status: "ready", message: null };
    } catch (error) {
      if (signal.aborted) return view();
      listing = { status: "error", message: error instanceof Error && error.message ? error.message : "Your other computers could not be listed." };
    }
    refreshing = null;
    if (started) cancelRelist = options.schedule(() => { void refresh(true); }, listing.status === "error" ? RELIST_AFTER_ERROR_MS : RELIST_MS);
    notify();
    return view();
  };
  const refresh = (quiet: boolean): Promise<RemoteRuntimesView> => {
    const account = options.session();
    if (disposed || !account) return Promise.resolve(view());
    refreshing ??= load(account, controller.signal, quiet);
    return refreshing;
  };
  /** What a change to a computer's registration needs; throws for one that is not listed. */
  const listedComputer = (runtimeId: string): { account: AccountSession; connection: RuntimeConnection } => {
    const account = options.session();
    const connection = connections.get(runtimeId);
    if (disposed || !account || !connection) throw new Error("This computer is no longer on your account.");
    return { account, connection };
  };
  const inboxes = () => [...connections.values()].flatMap(({ entry, inbox }) => {
    const snapshot = inbox.snapshot();
    return snapshot ? [{ runtimeId: entry.installationId, items: snapshot.items }] : [];
  });

  return {
    view,
    refresh: () => refresh(false),
    async rename(runtimeId, name) {
      const { account, connection } = listedComputer(runtimeId);
      const { signal } = controller;
      let renamed: RuntimeDirectoryEntry;
      try { renamed = await options.control.rename(account, runtimeId, name, signal); }
      catch { throw new Error(`${connection.entry.name} could not be renamed. Check your connection and try again.`); }
      // A list requested before the change can still have the old name, so let it finish first.
      await refreshing;
      const current = connections.get(runtimeId);
      if (!signal.aborted && current) { current.entry = { ...current.entry, name: renamed.name }; notify(); }
      return view();
    },
    async remove(runtimeId, uninstall) {
      const { account, connection: { entry, session } } = listedComputer(runtimeId);
      const isServer = entry.environment === "server";
      if (isServer && servers.step()) throw new Error("Nora is still setting up a server. Wait for it to finish.");
      // A desktop that is answering has its own switch, and would only put itself back. A server has nobody at it.
      if (!isServer && connectionStatus(entry, session.getSnapshot(), options.now()).status !== "offline") throw new Error(`${entry.name} is not offline. Turn off ${NORA_RELAY_NAME} on that computer instead.`);
      const { signal } = controller;
      // First, so that a server which could not be uninstalled is still listed and can be tried again.
      if (isServer && uninstall) await servers.uninstall(runtimeId, signal);
      try { await options.control.remove(account, runtimeId, signal); }
      catch { throw new Error(`${entry.name} could not be removed. Check your connection and try again.`); }
      // A list requested before the removal can still include the computer, so let it finish first.
      await refreshing;
      if (!signal.aborted) { disconnect(runtimeId); notify(); }
      if (isServer && !uninstall) await servers.release(runtimeId, signal);
      return view();
    },
    async setUpServer(request) {
      const account = options.session();
      if (disposed || !account) throw new Error("Sign in to your Nora account to set up a server.");
      const { signal } = controller;
      const outcome = await servers.run(account, request, signal);
      if (outcome.status !== "done" || signal.aborted) return outcome;
      // What the old version said about itself no longer holds, and a connection asks only once.
      if (request.kind === "update") disconnect(request.runtimeId);
      // A list requested before the server was added would not include it.
      await refreshing;
      if (!signal.aborted) await refresh(false);
      return outcome;
    },
    cancelServerSetup: () => servers.cancel(),
    endpoint: (environmentId) => connections.get(environmentId)?.endpoint ?? null,
    terminals: (runtimeId) => connections.get(runtimeId)?.terminals ?? null,
    inboxes,
    async updateInbox(runtimeId, command) {
      const connection = connections.get(runtimeId);
      if (!connection) throw new Error("This computer is no longer on your account.");
      if (connectionStatus(connection.entry, connection.session.getSnapshot(), options.now()).status !== "online") throw new Error(`${connection.entry.name} is offline. Try again once it reconnects.`);
      await connection.inbox.execute(command);
      return inboxes();
    },
    onInboxesChanged(listener) {
      inboxListeners.add(listener);
      return () => { inboxListeners.delete(listener); };
    },
    start() {
      started = true;
      void refresh(false);
    },
    sessionChanged() {
      if (disposed) return;
      disconnectAll();
      notify();
      if (started) void refresh(false);
    },
    shutdown() { disposed = true; disconnectAll(); }
  };
}
