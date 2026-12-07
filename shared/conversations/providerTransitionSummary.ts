import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ProviderTransitionDiff } from "@shared/types/conversation/providerBinding.types";

export function diffProviderTransition(from: ProviderBinding, to: ProviderBinding): ProviderTransitionDiff {
  return {
    providerChanged: from.kind !== to.kind || from.instanceId !== to.instanceId,
    modelChanged: from.model !== to.model,
    policyChanged: from.permissionPolicy !== to.permissionPolicy,
    reasoningChanged: from.reasoning !== to.reasoning,
    subagentModelChanged: (from.subagentModel ?? null) !== (to.subagentModel ?? null)
  };
}

function changedSettingLabels(diff: ProviderTransitionDiff): string[] {
  const labels: string[] = [];
  if (diff.policyChanged) labels.push("permissions");
  if (diff.reasoningChanged) labels.push("reasoning");
  if (diff.subagentModelChanged) labels.push("subagent model");
  return labels;
}

/** Human-readable milestone text recorded when a thread hands off to a new provider or model setting. */
export function formatProviderTransitionText(from: ProviderBinding, to: ProviderBinding): string {
  const diff = diffProviderTransition(from, to);
  if (diff.providerChanged) {
    return `Switched from ${from.kind} / ${from.model} to ${to.kind} / ${to.model} with saved context.`;
  }
  if (diff.modelChanged) {
    return `Switched model from ${from.model} to ${to.model} with saved context.`;
  }
  const settings = changedSettingLabels(diff);
  const summary = settings.length ? settings.join(", ") : "settings";
  return `Updated ${summary} on ${to.model} with saved context.`;
}

/** Short composer notice shown only when a user has staged a mid-thread provider/model change before sending. */
export function describePendingProviderTransition(from: ProviderBinding, to: ProviderBinding): string {
  const diff = diffProviderTransition(from, to);
  if (diff.providerChanged) {
    return `Next send switches to ${to.kind} / ${to.model} with saved context.`;
  }
  if (diff.modelChanged) {
    return `Next send switches to ${to.model} with saved context.`;
  }
  const settings = changedSettingLabels(diff);
  const summary = settings.length ? settings.join(", ") : "settings";
  return `Next send applies updated ${summary} with saved context.`;
}
