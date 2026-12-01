import type { LucideIcon } from "lucide-react";
import type { KeybindingCommandId } from "@shared/types/keybindings/keybindings.types";

export interface SidebarIconButtonProps {
  label: string;
  commandId?: KeybindingCommandId;
  icon: LucideIcon;
  active: boolean;
  /** A count shown on the icon, such as what in the inbox needs the user; hidden at zero. */
  badge?: number;
  draggable?: boolean;
  onSelect(): void;
}
