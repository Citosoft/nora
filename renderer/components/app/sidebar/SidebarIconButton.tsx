import { Button } from "@/components/ui/button";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import type { SidebarIconButtonProps } from "@/components/app/types/sidebarNavigation.types";

export function SidebarIconButton({ label, commandId, icon: Icon, active, previewing = false, badge = 0, draggable = false, onPointerEnter, onSelect }: SidebarIconButtonProps) {
  const name = badge > 0 ? `${label}, ${badge} waiting` : label;
  const stateClass = active
    ? "bg-secondary text-foreground"
    : previewing
      ? "bg-muted/80 text-foreground"
      : "text-muted-foreground";
  return <Button type="button" variant="ghost" size="icon" draggable={draggable || undefined} aria-label={name} aria-pressed={active} tooltip={<KeybindingTooltip label={name} commandId={commandId} />}
    onPointerEnter={onPointerEnter} onClick={onSelect} className={`relative size-9 shrink-0 ${stateClass}`}>
    <Icon className="size-5" aria-hidden="true" />
    {badge > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-semibold tabular-nums leading-none text-white">
      {badge > 99 ? "99+" : badge}</span>}
  </Button>;
}
