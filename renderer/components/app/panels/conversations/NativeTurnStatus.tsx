import { useExperience } from "@/components/app/hooks/useExperience";
import { PaneAwareThinkingOrb } from "@/components/app/shared/PaneAwareThinkingOrb";
import type { NativeTurnActivityProps } from "@/components/app/types/nativeActivity.types";
import { TURN_ACTIVITY_ORBS } from "@shared/conversations/turnActivityOrbs";

/** The live line under a running turn, driven by normalized provider activity. */
export function NativeTurnStatus({ activity }: NativeTurnActivityProps) {
  const work = useExperience() === "work";
  return <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
    <PaneAwareThinkingOrb state={TURN_ACTIVITY_ORBS[activity.kind]} size={32} className="shrink-0" aria-hidden />
    <span className="min-w-0 truncate text-shimmer">{work && activity.kind === "working" ? "Working…" : activity.label}</span>
  </p>;
}
