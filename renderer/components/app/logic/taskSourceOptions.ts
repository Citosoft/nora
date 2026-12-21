import { isAiRuntimeTaskProvider } from "@shared/ai/settings";
import type { AiMemoryReviewProvider, AiRuntimeTaskProvider, AiSimpleTaskProvider } from "@shared/types/ai.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { BuildTaskSourceOptionsInput, TaskSourceOption } from "@/components/app/types/modelPicker.types";
import { disabledProviderKinds, enabledNativeProviders } from "./enabledProviders";

function runtimeProviderLabel(
  kind: AiRuntimeTaskProvider,
  providers: readonly NativeProvider[],
  agentCatalog: BuildTaskSourceOptionsInput["agentCatalog"]
): string {
  return providers.find((entry) => entry.kind === kind)?.label
    ?? agentCatalog?.find((entry) => entry.id === kind)?.label
    ?? (kind === "codex" ? "Codex" : kind === "claude" ? "Claude" : kind);
}

/**
 * Builds the background AI task source list from every installed, enabled runtime provider
 * (native and ACP), plus Cloud API and optionally Local model. Preserves an already-saved
 * runtime source with a `(disabled)` or `(unavailable)` tag if it is no longer selectable.
 */
export function buildTaskSourceOptions(
  input: BuildTaskSourceOptionsInput<AiSimpleTaskProvider> & { includeLocal: true }
): TaskSourceOption<AiSimpleTaskProvider>[];
export function buildTaskSourceOptions(
  input: BuildTaskSourceOptionsInput<AiMemoryReviewProvider> & { includeLocal: false }
): TaskSourceOption<AiMemoryReviewProvider>[];
export function buildTaskSourceOptions({
  providers,
  agentCatalog,
  selected,
  includeLocal
}: BuildTaskSourceOptionsInput): TaskSourceOption[] {
  const disabled = disabledProviderKinds(agentCatalog);
  const enabled = enabledNativeProviders(providers, agentCatalog);
  const byKind = new Map<AiRuntimeTaskProvider, NativeProvider>();
  for (const entry of enabled) {
    if (!isAiRuntimeTaskProvider(entry.kind)) continue;
    const existing = byKind.get(entry.kind);
    if (!existing || (existing.instanceId !== "local" && entry.instanceId === "local")) {
      byKind.set(entry.kind, entry);
    }
  }
  const options: TaskSourceOption[] = [];
  for (const [kind, entry] of byKind) {
    options.push({ value: kind, label: `${entry.label} runtime (existing sign-in)` });
  }
  if (isAiRuntimeTaskProvider(selected) && !byKind.has(selected)) {
    const label = runtimeProviderLabel(selected, providers, agentCatalog);
    const suffix = disabled.has(selected) ? "(disabled)" : "(unavailable)";
    options.push({ value: selected, label: `${label} runtime (existing sign-in) ${suffix}` });
  }
  options.push({ value: "cloud", label: "Cloud API (BYOK)" });
  if (includeLocal) {
    options.push({ value: "local", label: "Local model" });
  }
  return options;
}
