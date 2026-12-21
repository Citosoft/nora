import { useCallback, useEffect, useSyncExternalStore } from "react";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ModelCatalogStore } from "@/components/app/types/modelPicker.types";

const idle = { status: "idle" } as const;
const unsubscribed = () => () => {};

export function useNativeModelCatalog(store: ModelCatalogStore | null, provider: NativeProvider | null, enabled = true) {
  const key = provider ? nativeProviderKey(provider) : "";
  const snapshot = useCallback(() => store?.get(key) ?? idle, [store, key]);
  const state = useSyncExternalStore(store?.subscribe ?? unsubscribed, snapshot);
  const kind = provider?.kind;
  const instanceId = provider?.instanceId;
  useEffect(() => {
    if (store && enabled && kind && instanceId) void store.load({ kind, instanceId });
  }, [store, kind, instanceId, enabled]);
  return state;
}
