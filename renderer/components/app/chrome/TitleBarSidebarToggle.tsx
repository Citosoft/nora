import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import type { TitleBarSidebarToggleProps } from "@/components/app/types/titleBarSidebarToggle.types";
import { Button } from "@/components/ui/button";
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from "lucide-react";

/** Keep the shortcut tied to the sidebar being toggled, even when their positions are swapped. */
export function TitleBarSidebarToggle({ side, target, collapsed, iconToneClass, onToggle }: TitleBarSidebarToggleProps) {
  const label = `${collapsed ? "Expand" : "Collapse"} ${target === "workspace" ? "projects" : "changes"} sidebar`;
  const Icon = side === "left"
    ? collapsed ? PanelLeftOpen : PanelLeftClose
    : collapsed ? PanelRightOpen : PanelRightClose;
  return <Button type="button" variant="ghost" size="icon" onClick={onToggle} aria-label={label}
    tooltip={<KeybindingTooltip label={label} commandId={target === "workspace" ? "toggle-workspace-sidebar" : "toggle-changes-sidebar"} />}
    className={`app-no-drag grid h-8 shrink-0 place-items-center ${side === "left" ? "w-8 rounded-md hover:bg-accent/60" : "w-11 rounded-none hover:bg-accent"} ${iconToneClass} transition hover:text-foreground`}>
    <Icon className="size-3.5" />
  </Button>;
}
