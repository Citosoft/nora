import { useEffect, useMemo } from "react";
import { useEnabledNativeProviders } from "@/components/app/hooks/useEnabledNativeProviders";
import { useModelCatalogs } from "@/components/app/hooks/useModelCatalogs";
import { checkoutModelCatalog } from "@/components/app/logic/modelCatalogStore";
import { checkSignedOut } from "@/components/app/logic/signedOutProviders";
import type { ModelCatalogDeps } from "@/components/app/types/modelPicker.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

const NONE: readonly NativeProvider[] = [];

/** The providers to sign in to when none can be used yet; empty while checking or once one is signed in. */
export function useSignedOutProviders(source: ModelCatalogDeps, enabled: boolean): readonly NativeProvider[] {
  const providers = useEnabledNativeProviders();
  const store = useMemo(() => checkoutModelCatalog(source), [source]);
  const catalog = useModelCatalogs(store, NONE);
  const { signedOut, next } = useMemo(() => checkSignedOut(providers, catalog), [providers, catalog]);
  useEffect(() => { if (enabled && next) void store.load(next); }, [enabled, next, store]);
  const waiting = enabled && signedOut.length > 0;
  // People also sign in outside Nora, such as in a terminal.
  useEffect(() => {
    if (!waiting) return;
    const onFocus = (): void => { for (const provider of signedOut) void store.load(provider, true); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [waiting, signedOut, store]);
  return waiting ? signedOut : NONE;
}
