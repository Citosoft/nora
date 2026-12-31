import { useContext, useSyncExternalStore } from "react";
import { RemoteRuntimesContext } from "@/components/app/context/remoteRuntimesContext";
import { activeRemoteHost, selectedRemoteHost } from "@/components/app/logic/remote-runtimes/hosts";
import type { RemoteHost, RemoteRuntimesState, RemoteRuntimesStore } from "@/components/app/types/remoteRuntimes.types";

export function useRemoteRuntimesStore(): RemoteRuntimesStore {
  return useContext(RemoteRuntimesContext);
}

export function useRemoteRuntimes(): RemoteRuntimesState {
  const store = useRemoteRuntimesStore();
  return useSyncExternalStore(store.subscribe, store.snapshot);
}

/** The computer whose workspace is on screen, or null while it is one of this computer's. */
export function useActiveRemoteHost(): RemoteHost | null {
  return activeRemoteHost(useRemoteRuntimes());
}

/** The computer whose workspace is chosen, even while Bots, Inbox, Apps or Home covers it; null while it is this one. */
export function useSelectedRemoteHost(): RemoteHost | null {
  return selectedRemoteHost(useRemoteRuntimes());
}
