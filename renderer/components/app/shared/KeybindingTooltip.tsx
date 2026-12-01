import { KeybindingKeys } from "@/components/app/shared/KeybindingKeys";
import type { KeybindingTooltipProps } from "@/components/app/types/keybindingTooltip.types";

/** Tooltip content that follows the command's current platform and user binding. */
export function KeybindingTooltip({ label, commandId }: KeybindingTooltipProps) {
  return <span className="inline-flex items-center gap-3">
    <span>{label}</span>
    {commandId && <KeybindingKeys commandId={commandId} />}
  </span>;
}
