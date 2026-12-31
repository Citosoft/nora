import { defaultNativeModelId } from "@shared/conversations/modelDefaults";
import type { AgentCatalogEntry } from "@shared/appTypes";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ExecutionFailure, ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ProviderBindingResolution } from "@shared/types/conversation/providerBinding.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import { enabledNativeProviders } from "@/components/app/logic/enabledProviders";
import { inheritedSubagentModel, resolveModelBinding } from "@/components/app/logic/modelBinding";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import type { ResolveHandoverBindingInput, UsageLimitPromptCheckInput } from "@/components/app/types/usageLimitHandover.types";

/** Continuation prompt sent when handing an exhausted thread over to another provider. */
export const USAGE_LIMIT_HANDOVER_INSTRUCTION =
  "Continue from where the previous provider stopped before hitting its usage limit.";

/** Window within which a recently failed run still auto-prompts if the user opens the thread after it failed. */
export const USAGE_LIMIT_RECENT_FAILURE_WINDOW_MS = 30 * 60_000;

/** True when a failure indicates provider usage exhaustion that requires waiting for a reset (not a per-run budget cap or already-passed reset). */
export function isWaitForResetUsageLimitFailure(failure: ExecutionFailure | null | undefined, now = new Date()): boolean {
  if (!failure || failure.code !== "usage-limit" || !failure.retryable) return false;
  if (!failure.resetsAt) return true;
  const resetAt = Date.parse(failure.resetsAt);
  if (Number.isNaN(resetAt)) return true;
  return resetAt > now.getTime();
}

/** True when the usage-limit handover dialog should open automatically for a failed run on the visible thread. */
export function shouldAutoPromptUsageLimitHandover(input: UsageLimitPromptCheckInput): boolean {
  const { visible, canChangeProvider, hasAlternativeProviders, run, dismissed, observedLive, now = new Date() } = input;
  if (!visible || !canChangeProvider || !hasAlternativeProviders || !run || dismissed) return false;
  if (run.state !== "failed" || !isWaitForResetUsageLimitFailure(run.failure, now)) return false;
  if (observedLive) return true;
  const updatedAt = Date.parse(run.updatedAt);
  if (Number.isNaN(updatedAt)) return false;
  return now.getTime() - updatedAt <= USAGE_LIMIT_RECENT_FAILURE_WINDOW_MS;
}

/** Enabled installed providers other than the thread's exhausted provider/account. */
export function alternativeHandoverProviders(
  providers: readonly NativeProvider[],
  current: Pick<ProviderBinding, "kind" | "instanceId"> | null,
  agentCatalog?: readonly Pick<AgentCatalogEntry, "id" | "enabled">[] | null
): NativeProvider[] {
  const enabled = enabledNativeProviders(providers, agentCatalog);
  if (!current) return enabled;
  const currentKey = nativeProviderKey(current);
  return enabled.filter((provider) => nativeProviderKey(provider) !== currentKey);
}

/** Picks the best initial model for a handover target: configured default, first starred favorite for that provider, or catalog default. */
export function defaultHandoverModelId(
  catalog: ModelCatalogState,
  provider: NativeProvider | null,
  defaults: ThreadModelDefault | null,
  favorites: readonly ThreadModelDefault[]
): string | null {
  if (!provider || catalog.status !== "available") return null;
  const providerKey = nativeProviderKey(provider);
  if (defaults && nativeProviderKey(defaults) === providerKey) {
    const matchedDefault = defaultNativeModelId(catalog.catalog, defaults);
    if (matchedDefault) return matchedDefault;
  }
  for (const favorite of favorites) {
    if (nativeProviderKey(favorite) !== providerKey) continue;
    const matchedFavorite = defaultNativeModelId(catalog.catalog, favorite);
    if (matchedFavorite) return matchedFavorite;
  }
  return catalog.catalog.models[0]?.id ?? null;
}

/** Preserves the thread's permission policy when the target provider offers the same id, otherwise uses the target provider's first policy. */
export function defaultHandoverPolicyId(
  catalog: ModelCatalogState,
  current: Pick<ProviderBinding, "permissionPolicy"> | null
): string {
  if (catalog.status !== "available") return "";
  if (current && catalog.catalog.policies.some((entry) => entry.id === current.permissionPolicy)) {
    return current.permissionPolicy;
  }
  return catalog.catalog.policies[0]?.id ?? "";
}

/** Resolves a handover target provider and model into a validated provider binding. */
export function resolveHandoverBinding(input: ResolveHandoverBindingInput): ProviderBindingResolution {
  const { provider, catalog, currentProvider, modelId, defaults, favorites, subagentDefault } = input;
  const resolvedModelId = modelId ?? defaultHandoverModelId(catalog, provider, defaults, favorites);
  const policyId = defaultHandoverPolicyId(catalog, currentProvider);
  const subagentModel = inheritedSubagentModel(catalog, provider, subagentDefault, null);
  return resolveModelBinding({
    provider,
    catalog,
    modelId: resolvedModelId,
    policyId,
    reasoning: null,
    subagentModel,
    locked: null
  });
}
