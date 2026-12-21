import { useSyncExternalStore } from "react";
import type { ProviderConnectionKind } from "@shared/types/provider/account.types";
import { getKnownProviderConnection, subscribeKnownProviderConnections } from "@/components/app/logic/providerConnectionStore";

/** Subscribes to the last known connection kind (`subscription` or `api`) for a provider instance. */
export function useKnownProviderConnection(kind: string, instanceId = "local"): ProviderConnectionKind | undefined {
  return useSyncExternalStore(
    subscribeKnownProviderConnections,
    () => getKnownProviderConnection(kind, instanceId),
    () => undefined
  );
}
