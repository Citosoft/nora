import { createContext, useEffect, useMemo, type ReactElement, type ReactNode } from "react";
import { createLiveConversationClient } from "@/components/app/clients/liveConversationClient";
import { createComputerInboxClient, inboxClient } from "@/components/app/clients/inboxClient";
import { remoteRuntimesClient } from "@/components/app/clients/remoteRuntimesClient";
import { createInboxStore } from "@/components/app/logic/inbox/store";
import { createRemoteRuntimesStore, NO_REMOTE_RUNTIMES } from "@/components/app/logic/remote-runtimes/store";
import { createRemoteRoutineSource } from "@/components/app/logic/routines/remoteSource";
import { createRemoteWorkbench } from "@/components/app/logic/remote-workbench/store";
import { createThreadLayoutPersistence } from "@/components/app/logic/thread-workspace/persistence";
import { createThreadWorkspaceStore } from "@/components/app/logic/thread-workspace/store";
import type { RemoteHostIdentity, RemoteRuntimesStore } from "@/components/app/types/remoteRuntimes.types";

const ROUTINE_REFRESH_MS = 20_000;

/** The account's other computers, for the whole window. */
export const RemoteRuntimesContext = createContext<RemoteRuntimesStore>(NO_REMOTE_RUNTIMES);
/** Set around threads that run on another computer; null around this computer's own. */
export const RemoteHostContext = createContext<RemoteHostIdentity | null>(null);

export function RemoteRuntimesProvider({ children }: { children: ReactNode }): ReactElement {
  const store = useMemo(() => createRemoteRuntimesStore({
    client: remoteRuntimesClient,
    createInbox: (runtimeId) => createInboxStore({ client: createComputerInboxClient(inboxClient, runtimeId) }),
    createRoutines: (runtimeId) => createRemoteRoutineSource({ request: (request) => remoteRuntimesClient.routines(runtimeId, request),
      repeat: (callback) => { const timer = window.setInterval(callback, ROUTINE_REFRESH_MS); return () => window.clearInterval(timer); } }),
    createWorkbench: (runtimeId) => createRemoteWorkbench({ request: (request) => remoteRuntimesClient.workbench(runtimeId, request),
      // One that is gone already has nothing left to let go of.
      releaseTerminal: (terminalId) => { remoteRuntimesClient.terminal(runtimeId, terminalId, { kind: "unwatch" }).catch(() => undefined); } }),
    createThreads: (boot, online, unread) => createThreadWorkspaceStore({
      boot, unread, nextId: () => crypto.randomUUID(), now: () => new Date().toISOString(),
      persistence: createThreadLayoutPersistence(localStorage, boot.environmentId),
      client: createLiveConversationClient(boot.environmentId, online)
    })
  }), []);
  useEffect(() => store.start(), [store]);
  return <RemoteRuntimesContext.Provider value={store}>{children}</RemoteRuntimesContext.Provider>;
}
