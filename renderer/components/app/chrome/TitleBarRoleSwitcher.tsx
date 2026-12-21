import { useContext } from "react";
import { roleSelectionLabel } from "@shared/personalization/profiles";
import { rolePresentation } from "@/components/app/constants/rolePresentation";
import { NativeRuntimeContext } from "@/components/app/context/nativeRuntimeContext";
import { WorkRoleDialog } from "@/components/app/panels/personalization/WorkRoleDialog";
import type { TitleBarRoleSwitcherProps } from "@/components/app/types/windowChrome.types";
import { cn } from "@/lib/utils";

export function TitleBarRoleSwitcher({ compact, iconToneClass }: TitleBarRoleSwitcherProps) {
  const native = useContext(NativeRuntimeContext);
  if (!native) return null;
  const role = native.boot.personalization.defaultRole;
  const label = role ? roleSelectionLabel(role) : "Choose role";
  const Icon = rolePresentation[role?.id ?? "general"].icon;
  return <WorkRoleDialog>
    <button type="button" aria-label={`Change work role, currently ${label}`} title={`Change work role · ${label}`}
      className={cn("app-no-drag flex h-8 min-w-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition hover:bg-accent/60 hover:text-foreground", iconToneClass)}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {!compact && <span className="max-w-[10rem] truncate">{label}</span>}
    </button>
  </WorkRoleDialog>;
}
