import { usageTone } from "@shared/usage/tone";
import type { RemoteProviderUsage } from "@shared/types/remote-access/runtimeApi.types";
import type { UsageMeter, UsageWindow } from "@/types/providerUsage.types";

export function usageMeter({ id, label, percentLeft, resetsLabel }: UsageWindow): UsageMeter {
  const percentUsed = Math.round(100 - percentLeft);
  return { id, label, percentUsed, tone: usageTone(percentUsed), resets: resetsLabel ? `Resets ${resetsLabel}` : "Reset time not reported" };
}

/** One line for the model sheet. The computer lists a provider's main limits first, so two are enough. */
export function summarizeUsage(usage: RemoteProviderUsage): string {
  const meters = usage.windows.slice(0, 2).map(usageMeter);
  return meters.length ? meters.map(({ label, percentUsed }) => `${label} ${percentUsed}% used`).join(" · ") : usage.notice ?? "No limits reported";
}
