import type { KeybindingCommandId } from "@shared/types/keybindings/keybindings.types";

export interface KeybindingTooltipProps {
  label: string;
  commandId?: KeybindingCommandId;
}
