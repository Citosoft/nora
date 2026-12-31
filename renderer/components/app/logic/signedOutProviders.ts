import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import type { SignedOutCheck } from "@/components/app/types/providerSetup.types";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

/**
 * Whether every provider that answers is signed out. Checking a provider starts its runtime, so this asks for one at a
 * time (`next`) and stops at the first that can be used. Providers that cannot be read do not count either way.
 */
export function checkSignedOut(providers: readonly NativeProvider[], catalog: (key: string) => ModelCatalogState): SignedOutCheck {
  const signedOut: NativeProvider[] = [];
  for (const provider of providers) {
    const state = catalog(nativeProviderKey(provider));
    if (state.status === "idle" || state.status === "loading") return { signedOut: [], next: provider };
    if (state.status === "unavailable") continue;
    if (state.catalog.authentication !== "required") return { signedOut: [], next: null };
    signedOut.push(provider);
  }
  return { signedOut, next: null };
}
