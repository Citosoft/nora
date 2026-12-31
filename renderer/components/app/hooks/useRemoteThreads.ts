import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { RemoteHostThreads } from "@/components/app/types/remoteRuntimes.types";
import type { ThreadWorkspaceSnapshot, ThreadWorkspaceStore } from "@/components/app/types/thread-workspace/state.types";
import { useRemoteRuntimes } from "./useRemoteRuntimes";
import { useStableList } from "./useStableList";

function followAll(stores: readonly ThreadWorkspaceStore[]) {
  let states: readonly ThreadWorkspaceSnapshot[] = stores.map((store) => store.snapshot());
  return {
    start(): () => void { const stops = stores.map((store) => store.start()); return () => { for (const stop of stops) stop(); }; },
    subscribe(listener: () => void): () => void { const stops = stores.map((store) => store.subscribe(listener)); return () => { for (const stop of stops) stop(); }; },
    snapshot(): readonly ThreadWorkspaceSnapshot[] {
      const next = stores.map((store) => store.snapshot());
      if (next.some((state, index) => state !== states[index])) states = next;
      return states;
    }
  };
}

/** The threads on the account's other computers, kept current while a view using this is on screen. */
export function useRemoteThreads(): readonly RemoteHostThreads[] {
  const { hosts } = useRemoteRuntimes();
  // Hosts change with every inbox update; following their threads restarts only when the computers themselves change.
  const current = useStableList(hosts.flatMap((host) => host.content ? [host.content.threads] : []));
  const followed = useMemo(() => followAll(current), [current]);
  useEffect(() => followed.start(), [followed]);
  const states = useSyncExternalStore(followed.subscribe, followed.snapshot);
  return useMemo(() => hosts.filter((host) => host.content).flatMap((host, index) => states[index] ? [{ host, state: states[index] }] : []), [hosts, states]);
}
