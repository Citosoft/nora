import { defaultNativeProvider, defaultNativeModelId } from "@shared/conversations/modelDefaults";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ProviderModel } from "@shared/types/provider/catalog.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import type { ModelBindingInput, ModelCatalogState } from "@/components/app/types/modelPicker.types";
import type { ProviderBindingResolution } from "@shared/types/conversation/providerBinding.types";
import { resolveProviderBinding, selectedCatalogModel } from "@shared/conversations/providerBinding";

export function selectedNativeModel(catalog: ModelCatalogState, modelId: string | null): ProviderModel | null {
  return catalog.status === "idle" || catalog.status === "loading" ? null : selectedCatalogModel(catalog, modelId);
}

/** A new thread's provider before one is chosen: the previous thread's provider while installed, otherwise the configured default, otherwise the first provider. */
export function inheritedNativeProvider(
  providers: readonly NativeProvider[],
  preferred: ThreadModelDefault | null,
  previous: ProviderBinding | null = null
): NativeProvider | null {
  if (previous) {
    const matched = providers.find((entry) => entry.kind === previous.kind && entry.instanceId === previous.instanceId);
    if (matched) return matched;
  }
  return defaultNativeProvider(providers, preferred);
}

/** The previous thread's model or configured default while it belongs to this provider and is still offered; null inherits the catalog's first model. */
export function inheritedModelId(
  catalog: ModelCatalogState,
  provider: NativeProvider | null,
  preferred: ThreadModelDefault | null,
  previous: ProviderBinding | null = null
): string | null {
  if (!provider || catalog.status !== "available") return null;
  if (previous && nativeProviderKey(provider) === nativeProviderKey(previous)) {
    const matched = defaultNativeModelId(catalog.catalog, previous);
    if (matched) return matched;
  }
  if (!preferred || nativeProviderKey(provider) !== nativeProviderKey(preferred)) return null;
  return defaultNativeModelId(catalog.catalog, preferred);
}

/** The previous thread's permission policy while it belongs to this provider and is still offered; otherwise the catalog's first policy. */
export function inheritedPolicyId(
  catalog: ModelCatalogState,
  provider: NativeProvider | null,
  previous: ProviderBinding | null = null
): string {
  if (catalog.status !== "available") return "";
  if (previous && provider && nativeProviderKey(provider) === nativeProviderKey(previous)) {
    if (catalog.catalog.policies.some((entry) => entry.id === previous.permissionPolicy)) return previous.permissionPolicy;
  }
  return catalog.catalog.policies[0]?.id ?? "";
}

/** The previous thread's reasoning effort while this provider and model still offer it; otherwise the provider's default (null). */
export function inheritedReasoning(
  catalog: ModelCatalogState,
  provider: NativeProvider | null,
  model: ProviderModel | null,
  previous: ProviderBinding | null = null
): string | null {
  if (catalog.status !== "available" || !catalog.catalog.capabilities.reasoning || !model) return null;
  if (previous && provider && nativeProviderKey(provider) === nativeProviderKey(previous) && previous.reasoning !== null) {
    return model.reasoningEfforts.includes(previous.reasoning) ? previous.reasoning : null;
  }
  return null;
}

export function inheritedSubagentModel(
  catalog: ModelCatalogState,
  provider: NativeProvider | null,
  preferred: ThreadModelDefault | null,
  previous: ProviderBinding | null = null
): string | null {
  if (catalog.status !== "available" || !catalog.catalog.capabilities.subagentModel || !provider) return null;
  if (previous && nativeProviderKey(provider) === nativeProviderKey(previous)) {
    return previous.subagentModel && catalog.catalog.models.some((entry) => entry.id === previous.subagentModel)
      ? previous.subagentModel
      : null;
  }
  return inheritedModelId(catalog, provider, preferred);
}

/** Waits while the catalog loads, then resolves exactly as the host-side importers do. */
export function resolveModelBinding(input: ModelBindingInput): ProviderBindingResolution {
  const { catalog } = input;
  if (catalog.status === "idle" || catalog.status === "loading") return { status: "blocked", message: null };
  return resolveProviderBinding({ ...input, catalog });
}

/** Explains when a model, permission or reasoning change takes effect, shared by the composer's pickers. */
export function bindingChangeHint(locked: boolean, continuation: boolean): string {
  if (locked) return "Use Change beside the model picker when the chat is idle.";
  return continuation ? "Changes apply with your next send in a fresh session with saved context." : "Settings apply to this new thread.";
}
