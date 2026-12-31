import type { ComputerKey, ComputerSoftware, ServerNoraUpdate, SoftwareUpdatesState, SoftwareUpdatesStore, SoftwareUpdatesStoreDeps } from "@/components/app/types/softwareUpdates.types";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { Software, SoftwareRequest } from "@shared/types/software-updates/software.types";

/** How soon a computer that is updating something is read again, and after a read of it failed. */
const FOLLOW_MS = 2_000;
const FOLLOW_AFTER_ERROR_MS = 5_000;

const NOT_READ: ComputerSoftware = { software: null, loading: false, error: null };

const providersBusy = (software: Software | null | undefined): boolean => software?.providers.some(({ update }) => update.status === "waiting" || update.status === "updating") ?? false;
const busy = (software: Software | null | undefined): boolean => providersBusy(software) || software?.app?.status === "downloading";

const installedIds = (software: Software): string => software.providers.filter(({ installed }) => installed).map(({ id }) => id).sort().join();

/** Outlives the page showing it, because updates go on after it is closed. */
export function createSoftwareUpdatesStore({ client, remote, schedule }: SoftwareUpdatesStoreDeps): SoftwareUpdatesStore {
  let state: SoftwareUpdatesState = { computers: new Map(), servers: new Map() };
  const listeners = new Set<() => void>();
  const reads = new Map<ComputerKey, symbol>();
  const follows = new Map<ComputerKey, () => void>();
  /** The version each other computer had when it was last read, so one that comes back or was updated is read again. */
  const readVersions = new Map<string, string | null>();
  let serverQueue: Promise<void> = Promise.resolve();

  const publish = (next: SoftwareUpdatesState): void => { state = next; for (const listener of [...listeners]) listener(); };
  const setComputer = (key: ComputerKey, change: Partial<ComputerSoftware>): void =>
    publish({ ...state, computers: new Map(state.computers).set(key, { ...(state.computers.get(key) ?? NOT_READ), ...change }) });
  const setServer = (runtimeId: string, update: ServerNoraUpdate | null): void => {
    const servers = new Map(state.servers);
    if (update) servers.set(runtimeId, update); else servers.delete(runtimeId);
    publish({ ...state, servers });
  };
  /** Whether a computer is connected and can be asked about its software. */
  const answers = (key: ComputerKey): boolean => {
    if (key === null) return true;
    const runtime = remote.snapshot().hosts.find((host) => host.runtime.runtimeId === key)?.runtime;
    return runtime !== undefined && runtime.connection.status === "online" && runtime.offers.software;
  };

  /** Computers do not announce a newly installed provider, so its threads and accounts are read again. */
  const followInstalled = (runtimeId: string, before: Software | null, after: Software): void => {
    const known = before ? installedIds(before) : remote.snapshot().hosts.find((host) => host.runtime.runtimeId === runtimeId)?.content?.boot.providers.length ? null : "";
    if (known !== null && known !== installedIds(after)) remote.reload(runtimeId);
  };
  const follow = (key: ComputerKey, delayMs: number): void => {
    follows.get(key)?.();
    follows.set(key, schedule(() => { follows.delete(key); if (answers(key)) void send(key, { kind: "read", recheck: false }); }, delayMs));
  };
  const send = async (key: ComputerKey, request: SoftwareRequest): Promise<void> => {
    const token = Symbol("read");
    reads.set(key, token);
    // Following an update is not worth a spinner each time.
    if (!busy(state.computers.get(key)?.software)) setComputer(key, { loading: true, error: null });
    try {
      const software = await client.request(key, request);
      if (reads.get(key) !== token) return;
      if (key !== null) followInstalled(key, state.computers.get(key)?.software ?? null, software);
      setComputer(key, { software, loading: false, error: null });
      if (busy(software)) follow(key, FOLLOW_MS);
    } catch (cause) {
      if (reads.get(key) !== token) return;
      setComputer(key, { loading: false, error: readIpcErrorMessage(cause, "Its updates could not be checked.") });
      if (busy(state.computers.get(key)?.software)) follow(key, FOLLOW_AFTER_ERROR_MS);
    }
  };

  const followRemote = (): void => {
    const { hosts } = remote.snapshot();
    const listed = new Set(hosts.map((host) => host.runtime.runtimeId));
    const gone = [...state.computers.keys()].filter((key) => key !== null && !listed.has(key));
    if (gone.length) publish({ computers: new Map([...state.computers].filter(([key]) => !gone.includes(key))), servers: new Map([...state.servers].filter(([key]) => listed.has(key))) });
    for (const key of [...readVersions.keys()]) if (!listed.has(key)) { readVersions.delete(key); reads.delete(key); }
    for (const { runtime: { runtimeId, version } } of hosts) {
      const next = answers(runtimeId) ? version : null;
      if (readVersions.get(runtimeId) === next) continue;
      readVersions.set(runtimeId, next);
      if (next !== null) void send(runtimeId, { kind: "read", recheck: false });
    }
  };
  /** Updating Nora restarts it, which would cut short a provider being updated there. */
  const providersDone = (runtimeId: string): Promise<void> => new Promise((resolve) => {
    let stop = (): void => {};
    const check = (): boolean => {
      if (answers(runtimeId) && providersBusy(state.computers.get(runtimeId)?.software)) return false;
      stop();
      resolve();
      return true;
    };
    if (check()) return;
    const stops = [subscribe(check), remote.subscribe(check)];
    stop = () => { for (const each of stops) each(); };
  });
  const subscribe = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

  const store: SoftwareUpdatesStore = {
    snapshot: () => state,
    subscribe,
    start() {
      void send(null, { kind: "read", recheck: false });
      followRemote();
      const stop = remote.subscribe(followRemote);
      return () => { stop(); for (const cancel of follows.values()) cancel(); follows.clear(); readVersions.clear(); };
    },
    recheck() {
      for (const key of [null, ...remote.snapshot().hosts.map((host) => host.runtime.runtimeId)]) if (answers(key)) void send(key, { kind: "read", recheck: true });
      publish({ ...state, servers: new Map([...state.servers].filter(([, { status }]) => status === "waiting" || status === "updating")) });
    },
    installProvider(computer, providerId) { void send(computer, { kind: "install-provider", providerId }); },
    updateProviders(computer, providerIds) { if (providerIds.length) void send(computer, { kind: "update-providers", providerIds: [...providerIds] }); },
    updateApp(computer) { void send(computer, { kind: "update-app" }); },
    updateServer(runtimeId, target) {
      const status = state.servers.get(runtimeId)?.status;
      if (status === "waiting" || status === "updating") return;
      setServer(runtimeId, { status: "waiting" });
      serverQueue = serverQueue.then(async () => {
        await providersDone(runtimeId);
        // Cancelled while it waited its turn.
        if (state.servers.get(runtimeId)?.status !== "waiting") return;
        setServer(runtimeId, { status: "updating" });
        try {
          const outcome = await remote.setUpServer({ kind: "update", runtimeId, target });
          setServer(runtimeId, outcome.status === "done" && outcome.note ? { status: "done", note: outcome.note } : null);
        } catch (cause) { setServer(runtimeId, { status: "failed", message: readIpcErrorMessage(cause, "Nora could not be updated there.") }); }
      });
    },
    cancelServer(runtimeId) {
      const status = state.servers.get(runtimeId)?.status;
      if (status === "waiting") setServer(runtimeId, null);
      else if (status === "updating") void remote.setUpServer({ kind: "cancel" });
    },
    updateAll(updates) {
      for (const { computer, providerIds, nora, noraReady } of updates) {
        // One request at a time to a computer: a later reply replaces an earlier one, and both carry everything.
        if (providerIds.length) store.updateProviders(computer, providerIds);
        if (!noraReady) continue;
        if (nora.status === "available") store.updateApp(computer);
        else if (computer !== null && (nora.status === "server-available" || nora.status === "failed") && nora.target) store.updateServer(computer, nora.target);
      }
    }
  };
  return store;
}
