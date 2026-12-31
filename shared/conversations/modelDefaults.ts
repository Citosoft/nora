import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import type { ProviderCatalog, ProviderCatalogResult } from "@shared/types/provider/catalog.types";

export function sameProviderInstance(left: Pick<NativeProvider, "kind" | "instanceId">, right: Pick<NativeProvider, "kind" | "instanceId">): boolean {
  return left.kind === right.kind && left.instanceId === right.instanceId;
}

/** Whether threads can run on this provider now. An unclear sign-in counts, because only the provider can settle it. */
export function canRunThreads(result: ProviderCatalogResult): boolean {
  return result.status === "available" && result.catalog.authentication !== "required";
}

/**
 * Desktop composers and remote starts inherit the same available provider and model. A configured default is kept even while it is
 * signed out, so its sign-in is offered; without one, the first usable provider is chosen.
 */
export function defaultNativeProvider(providers: readonly NativeProvider[], preferred: ThreadModelDefault | null,
  usable: (provider: NativeProvider) => boolean = () => true): NativeProvider | null {
  return providers.find(provider => preferred && sameProviderInstance(provider, preferred)) ?? providers.find(usable) ?? providers[0] ?? null;
}

/** `defaultNativeProvider` where catalogs are read on demand: one provider at a time, because reading one starts its runtime. */
export async function findDefaultProvider(providers: readonly NativeProvider[], preferred: ThreadModelDefault | null,
  usable: (provider: NativeProvider) => Promise<boolean>): Promise<NativeProvider | null> {
  const ruledOut = new Set<NativeProvider>();
  for (;;) {
    const provider = defaultNativeProvider(providers, preferred, entry => !ruledOut.has(entry));
    // A configured default, a lone provider and the last resort need no check.
    if (!provider || ruledOut.has(provider) || providers.length === 1 || (preferred && sameProviderInstance(provider, preferred))) return provider;
    if (await usable(provider)) return provider;
    ruledOut.add(provider);
  }
}
export function defaultNativeModelId(catalog: ProviderCatalog, preferred: ThreadModelDefault | null): string | null {
  return preferred && sameProviderInstance(catalog, preferred)
    && catalog.models.some((model) => model.id === preferred.model) ? preferred.model : null;
}
