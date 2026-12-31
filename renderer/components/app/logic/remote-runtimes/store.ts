import type { RemoteRuntimesView } from "@shared/types/remote-access/remoteRuntimes.types";
import type { RemoteHost, RemoteHostContent, RemoteRuntimesState, RemoteRuntimesStore, RemoteRuntimesStoreDeps } from "@/components/app/types/remoteRuntimes.types";
import type { ThreadWorkspaceStore } from "@/components/app/types/thread-workspace/state.types";
import type { RoutineSource } from "@/components/app/types/routineSource.types";
import type { InboxStore } from "@/components/app/types/inbox.types";
import { followThreads } from "@/components/app/logic/remote-workbench/followThreads";
import { createRemoteRoutineSource } from "@/components/app/logic/routines/remoteSource";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { namePersonalAfterComputer } from "./ownWorkspaces";

const EMPTY: RemoteRuntimesState = { status: "idle", message: null, hosts: [], selectedId: null, activeId: null, serverStep: null, plan: null };

const NO_ROUTINES = createRemoteRoutineSource({ async request() { throw new Error("This computer is no longer on your account."); }, repeat: () => () => {} });

/** For surfaces mounted without the account's other computers, where the workspace is always on this one. */
export const NO_REMOTE_RUNTIMES: RemoteRuntimesStore = {
  snapshot: () => EMPTY, subscribe: () => () => {}, start: () => () => {}, refresh() {}, open() {}, openThread: async () => false, close() {}, cover() {}, uncover() {},
  async rename() { throw new Error("This computer is no longer on your account."); },
  async remove() { throw new Error("This computer is no longer on your account."); },
  async setUpServer() { throw new Error("Servers cannot be set up here."); },
  async workspaces() { throw new Error("This computer is no longer on your account."); },
  async agentAccounts() { throw new Error("This computer is no longer on your account."); },
  async changeBots() { throw new Error("This computer is no longer on your account."); },
  routines: () => NO_ROUTINES,
  reload() {},
  async openAdded() {}
};

/**
 * The account's other computers as this window shows them. Workspaces are always looked up under a computer's ID, never
 * by workspace ID alone, because the same project on two computers has the same workspace ID.
 */
export function createRemoteRuntimesStore({ client, createThreads, createInbox, createWorkbench, createRoutines }: RemoteRuntimesStoreDeps): RemoteRuntimesStore {
  let state = EMPTY;
  const listeners = new Set<() => void>();
  /** The read each computer's content should come from; an older one finishing late is ignored. */
  const reads = new Map<string, symbol>();

  const routines = new Map<string, RoutineSource>();

  const publish = (next: RemoteRuntimesState): void => {
    state = next;
    for (const listener of [...listeners]) listener();
  };
  /** Following each listed computer's inbox; ended when it leaves the account. */
  const inboxes = new Map<string, () => void>();
  const visibility = new WeakMap<ThreadWorkspaceStore, boolean>();
  /** Only the thread on screen counts as read, and a tool covers it. */
  const showThreads = ({ runtime, content }: RemoteHost): void => {
    const workspaceId = content?.threads.snapshot().layout.focusedWorkspaceId;
    if (!content) return;
    const visible = runtime.runtimeId === state.activeId && !(workspaceId && content.workbench.snapshot(workspaceId).tool);
    if (visibility.get(content.threads) === visible) return;
    visibility.set(content.threads, visible);
    content.threads.setThreadVisible(visible);
  };
  const show = (activeId: string | null, selectedId = activeId): void => {
    if (activeId !== state.activeId || selectedId !== state.selectedId) publish({ ...state, activeId, selectedId });
    for (const host of state.hosts) showThreads(host);
  };
  const followInbox = (runtimeId: string): InboxStore => {
    const inbox = createInbox(runtimeId);
    const stopListening = inbox.subscribe(() => {
      const inboxItems = inbox.state().snapshot.items;
      if (find(runtimeId)?.inboxItems !== inboxItems) update(runtimeId, { inboxItems });
    });
    const stop = inbox.start();
    inboxes.set(runtimeId, () => { stopListening(); stop(); });
    return inbox;
  };
  const update = (runtimeId: string, change: Partial<Pick<RemoteHost, "content" | "error" | "inboxItems">>): void =>
    publish({ ...state, hosts: state.hosts.map((host) => host.runtime.runtimeId === runtimeId ? { ...host, ...change } : host) });
  const find = (runtimeId: string): RemoteHost | undefined => state.hosts.find((host) => host.runtime.runtimeId === runtimeId);

  const acceptBoot = (runtimeId: string, received: RemoteHostContent["boot"]): void => {
    const host = find(runtimeId);
    if (!host) return;
    const boot = namePersonalAfterComputer(received, host.runtime.name);
    const threads = host.content?.threads ?? createThreads(boot, () => find(runtimeId)?.runtime.connection.status === "online", host.inbox);
    threads.updateBoot(boot);
    const workbench = host.content?.workbench ?? createWorkbench(runtimeId);
    update(runtimeId, { content: { boot, threads, workbench }, error: null });
    const showCurrent = (): void => { const shown = find(runtimeId); if (shown) showThreads(shown); };
    showCurrent();
    if (!host.content) {
      followThreads({ threads, workbench });
      workbench.subscribe(showCurrent);
    }
    // A list that failed to load while the computer was away would otherwise keep showing that failure.
    void threads.refresh();
  };
  const read = (runtimeId: string): void => {
    const token = Symbol(runtimeId);
    reads.set(runtimeId, token);
    const current = (): boolean => reads.get(runtimeId) === token && find(runtimeId) !== undefined;
    client.boot(runtimeId).then((boot) => { if (current()) acceptBoot(runtimeId, boot); })
      .catch((cause: unknown) => { if (current()) update(runtimeId, { error: readIpcErrorMessage(cause, "This computer's workspaces could not be read.") }); });
  };
  /** Reads a computer whose content just changed; an earlier read may predate that. */
  const reread = async (runtimeId: string): Promise<void> => {
    const token = Symbol(runtimeId);
    reads.set(runtimeId, token);
    const boot = await client.boot(runtimeId);
    if (reads.get(runtimeId) === token) acceptBoot(runtimeId, boot);
  };
  const accept = (view: RemoteRuntimesView): void => {
    const before = new Map(state.hosts.map((host) => [host.runtime.runtimeId, host]));
    const hosts = view.runtimes.map((runtime): RemoteHost => {
      const known = before.get(runtime.runtimeId);
      return known ? { ...known, runtime } : { runtime, content: null, error: null, inbox: followInbox(runtime.runtimeId), inboxItems: [] };
    });
    const listed = new Set(hosts.map((host) => host.runtime.runtimeId));
    const keep = (runtimeId: string | null): string | null => runtimeId && listed.has(runtimeId) ? runtimeId : null;
    for (const runtimeId of [...reads.keys()]) if (!listed.has(runtimeId)) reads.delete(runtimeId);
    for (const [runtimeId, stop] of [...inboxes]) if (!listed.has(runtimeId)) { stop(); inboxes.delete(runtimeId); }
    publish({ status: view.status, message: view.message, serverStep: view.serverStep, plan: view.plan, hosts, selectedId: keep(state.selectedId), activeId: keep(state.activeId) });
    for (const { runtime, content } of hosts) {
      if (content && before.get(runtime.runtimeId)?.runtime.name !== runtime.name) acceptBoot(runtime.runtimeId, content.boot);
    }
    // Workspaces may have changed while a computer was away, so each new connection reads them again.
    for (const { runtime } of hosts) {
      if (runtime.connection.status === "online" && before.get(runtime.runtimeId)?.runtime.connection.status !== "online") read(runtime.runtimeId);
    }
  };
  const open = (runtimeId: string, workspaceId: string): void => {
    const threads = find(runtimeId)?.content?.threads;
    if (!threads) return;
    threads.focusWorkspace(workspaceId);
    show(runtimeId);
  };
  const fail = (cause: unknown): void => publish({ ...state, status: "error", message: readIpcErrorMessage(cause, "Your other computers could not be listed.") });

  return {
    snapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    start() {
      let current = true;
      const stop = client.onChanged((view) => { current = false; accept(view); });
      // Main connects by itself, usually before this window is listening.
      client.request({ kind: "view" }).then((view) => { if (current) accept(view); }, (cause) => { if (current) fail(cause); });
      return () => { current = false; stop(); };
    },
    refresh() {
      for (const { runtime } of state.hosts) if (runtime.connection.status === "online") read(runtime.runtimeId);
      client.request({ kind: "refresh" }).then(accept, fail);
    },
    async rename(runtimeId, name) { accept(await client.request({ kind: "rename", runtimeId, name })); },
    async remove(runtimeId, uninstall) { accept(await client.request({ kind: "remove", runtimeId, uninstall })); },
    setUpServer: (request) => client.setUpServer(request),
    agentAccounts: (runtimeId, request) => client.agentAccounts(runtimeId, request),
    workspaces: (runtimeId, request) => client.workspaces(runtimeId, request),
    async changeBots(runtimeId, request) {
      await client.botDefinitions(runtimeId, request);
      // The change is made by now, so failing to read it back is not a failed change; the next read shows it.
      await reread(runtimeId).catch(() => {});
      const content = find(runtimeId)?.content;
      if (!content) throw new Error("This computer is no longer on your account.");
      return content.boot;
    },
    routines(runtimeId) {
      const known = routines.get(runtimeId) ?? createRoutines(runtimeId);
      routines.set(runtimeId, known);
      return known;
    },
    reload(runtimeId) { if (find(runtimeId)?.runtime.connection.status === "online") read(runtimeId); },
    async openAdded(runtimeId, workspaceId) {
      await reread(runtimeId);
      open(runtimeId, workspaceId);
    },
    open,
    async openThread(runtimeId, conversationId) {
      const threads = find(runtimeId)?.content?.threads;
      if (!threads) return false;
      const known = (): boolean => threads.snapshot().summaries.some((entry) => entry.conversation.id === conversationId);
      // Threads are only followed while they are on screen, so a new one may not be known yet.
      if (!known()) await threads.refresh();
      if (!known() || find(runtimeId)?.content?.threads !== threads) return false;
      threads.openThread(conversationId);
      show(runtimeId);
      return true;
    },
    close() { if (state.selectedId) show(null); },
    cover() { if (state.activeId) show(null, state.selectedId); },
    uncover() { if (state.selectedId) show(state.selectedId); }
  };
}
