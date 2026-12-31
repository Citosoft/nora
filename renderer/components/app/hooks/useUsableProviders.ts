import { useCallback } from "react";
import { useModelCatalogs } from "@/components/app/hooks/useModelCatalogs";
import { catalogMayRunThreads } from "@/components/app/logic/modelBinding";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import type { ModelCatalogStore } from "@/components/app/types/modelPicker.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

const NONE: readonly NativeProvider[] = [];

/**
 * Tells a default choice which providers to skip for being signed out or broken. It loads nothing itself: the choice falls on a
 * provider not read yet, and showing that choice loads it, so providers start one at a time and only until one is usable.
 */
export function useUsableProviders(store: ModelCatalogStore | null): (provider: NativeProvider) => boolean {
  const catalog = useModelCatalogs(store, NONE);
  return useCallback((provider: NativeProvider) => catalogMayRunThreads(catalog(nativeProviderKey(provider))), [catalog]);
}
