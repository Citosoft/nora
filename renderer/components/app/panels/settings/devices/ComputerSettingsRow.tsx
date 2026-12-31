import { Badge } from "@/components/ui/badge";
import { settingAnchorAttributes } from "@/components/app/logic/settingsSearch";
import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import type { ComputerSettingsRowProps } from "@/components/app/types/remoteRuntimes.types";
import { settingRevealHighlightClassName } from "../settingsUi";

/** One computer in Settings: who it is and how it is doing, its actions, and whatever is open for it below. */
export function ComputerSettingsRow({ environment, name, searchTitle, badge, online, status, detail, nameForm, actions, children }: ComputerSettingsRowProps) {
  return <div role="group" aria-label={name} {...settingAnchorAttributes(searchTitle)} className={`px-5 py-3 ${settingRevealHighlightClassName}`}>
    <div className="flex items-center gap-3">
      <ComputerIcon environment={environment} className="size-4 shrink-0 text-muted-foreground" />
      {nameForm ?? <>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{name}</span>
            {badge && <Badge variant="secondary" className="shrink-0 px-1.5 py-0">{badge}</Badge>}
          </div>
          <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {online && <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />}{status}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">{actions}</div>
      </>}
    </div>
    <div className="mt-2 space-y-2 pl-7 empty:hidden">
      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      {children}
    </div>
  </div>;
}
