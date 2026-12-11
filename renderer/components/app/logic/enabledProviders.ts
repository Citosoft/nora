import type { AgentCatalogEntry } from "@shared/appTypes";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

const EMPTY_SET: ReadonlySet<string> = new Set();

/** Tool ids explicitly disabled in Nora's Providers settings. */
export function disabledProviderKinds(
  agentCatalog: readonly Pick<AgentCatalogEntry, "id" | "enabled">[] | null | undefined
): ReadonlySet<string> {
  if (!agentCatalog?.length) return EMPTY_SET;
  const disabled = new Set<string>();
  for (const tool of agentCatalog) {
    if (!tool.enabled) disabled.add(tool.id);
  }
  return disabled.size ? disabled : EMPTY_SET;
}

/** Installed runtimes whose agent has not been disabled in Nora's Providers settings. */
export function enabledNativeProviders(
  providers: readonly NativeProvider[],
  agentCatalog: readonly Pick<AgentCatalogEntry, "id" | "enabled">[] | null | undefined
): NativeProvider[] {
  const disabled = disabledProviderKinds(agentCatalog);
  if (!disabled.size) return [...providers];
  return providers.filter((provider) => !disabled.has(provider.kind));
}
