import { Button } from "@/components/ui/button";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import type { SidebarIconButtonProps } from "@/components/app/types/sidebarNavigation.types";

export function SidebarIconButton({ label, commandId, icon: Icon, active, previewing = false, badge = 0, badgeTone = "amber", badgeLabel = "waiting", draggable = false, disabled = false, disabledReason, onPointerEnter, onSelect }: SidebarIconButtonProps) {
  const name = badge > 0 ? `${label}, ${badge} ${badgeLabel}` : label;
  const badgeColor = badgeTone === "red" ? "bg-red-500" : "bg-amber-500";
  const stateClass = active
    ? "bg-secondary text-foreground"
    : previewing
      ? "bg-muted/80 text-foreground"
      : "text-muted-foreground";
  return <Button type="button" variant="ghost" size="icon" disabled={disabled} draggable={!disabled && draggable ? true : undefined} aria-label={name} aria-pressed={active}
    tooltip={disabled && disabledReason ? disabledReason : <KeybindingTooltip label={name} commandId={commandId} />}
    onPointerEnter={disabled ? undefined : onPointerEnter} onClick={disabled ? undefined : onSelect} className={`relative size-9 shrink-0 ${stateClass}`}>
    <Icon className="size-5" aria-hidden="true" />
    {badge > 0 && <span aria-hidden="true" className={`absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full ${badgeColor} px-1 text-[9px] font-semibold tabular-nums leading-none text-white`}>
      {badge > 99 ? "99+" : badge}</span>}
  </Button>;
}
