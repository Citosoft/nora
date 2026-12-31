import { DEFAULT_BOT_LIST_VIEW } from "@/components/app/logic/bot-list/view";
import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import { Button } from "@/components/ui/button";
import type { BotListNoticesProps } from "@/components/app/types/botList.types";

/** Says which devices are missing from the list, or why it is empty and how to bring bots back. */
export function BotListNotices({ unread, empty, view, onViewChange }: BotListNoticesProps) {
  return <>
    {unread.map((computer) => <p key={computer.id} role="status" className="flex items-center gap-1.5 px-2 py-1 text-xs text-muted-foreground">
      <ComputerIcon environment={computer.environment} className="size-3 shrink-0" /><span className="truncate">{computer.name}: {computer.status ?? "Loading…"}</span></p>)}
    {empty && <div role="status" className="px-2 py-4 text-xs text-muted-foreground"><p>{empty === "no-devices" ? "No devices are chosen." : "No matching bots."}</p>
      {empty === "no-devices" ? <Button type="button" variant="ghost" size="sm" className="mt-1 h-7 px-2 text-xs" onClick={() => onViewChange({ hiddenComputers: [], offline: "show" })}>Show all devices</Button>
        : view.show !== "all" && <Button type="button" variant="ghost" size="sm" className="mt-1 h-7 px-2 text-xs" onClick={() => onViewChange({ show: DEFAULT_BOT_LIST_VIEW.show })}>Show all bots</Button>}</div>}
  </>;
}
