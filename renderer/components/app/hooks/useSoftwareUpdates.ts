import { useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { SoftwareUpdatesContext } from "@/components/app/context/softwareUpdatesContext";
import { useRemoteRuntimes, useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { listComputerUpdates } from "@/components/app/logic/software-updates/computers";
import type { ComputerUpdates, SoftwareUpdatesState, SoftwareUpdatesStore } from "@/components/app/types/softwareUpdates.types";

export function useSoftwareUpdatesStore(): SoftwareUpdatesStore {
  const store = useContext(SoftwareUpdatesContext);
  if (!store) throw new Error("Software updates need their provider.");
  return store;
}

export function useSoftwareUpdates(): SoftwareUpdatesState {
  const store = useSoftwareUpdatesStore();
  return useSyncExternalStore(store.subscribe, store.snapshot);
}

/** Every computer's versions and updates, this one first. */
export function useComputerUpdates(ownName: string): ComputerUpdates[] {
  const state = useSoftwareUpdates();
  const remote = useRemoteRuntimes();
  return useMemo(() => listComputerUpdates(state, remote, ownName), [state, remote, ownName]);
}

const NEVER_CHANGES = (): (() => void) => () => {};

/** How many updates the account's other computers have; a number, so that following an update does not re-render the sidebar. */
export function useUpdatesElsewhere(): number {
  const store = useContext(SoftwareUpdatesContext);
  const remote = useRemoteRuntimesStore();
  const subscribe = useCallback((listener: () => void) => {
    if (!store) return NEVER_CHANGES();
    const stops = [store.subscribe(listener), remote.subscribe(listener)];
    return () => { for (const stop of stops) stop(); };
  }, [store, remote]);
  return useSyncExternalStore(subscribe, () => store ? listComputerUpdates(store.snapshot(), remote.snapshot(), "").reduce((total, { computer, available }) => total + (computer === null ? 0 : available), 0) : 0);
}
