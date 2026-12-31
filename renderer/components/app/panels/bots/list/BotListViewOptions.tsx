import { SlidersHorizontal } from "lucide-react";
import { DEFAULT_BOT_LIST_VIEW, botListViewSchema, isBotListViewChanged } from "@/components/app/logic/bot-list/view";
import { useWorkThreadVisibility } from "@/components/app/hooks/useWorkThreadVisibility";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import type { BotListViewOptionsProps } from "@/components/app/types/botList.types";
import { ComputerChecklist } from "./ComputerChecklist";

const fields = botListViewSchema.shape;

/** Filters, grouping and sorting, shared by the Bots sidebar and the Bots home. Device choices appear once there is another device. */
export function BotListViewOptions({ computers, view, onChange }: BotListViewOptionsProps) {
  const workThreads = useWorkThreadVisibility();
  const several = computers.length > 1;
  const changed = isBotListViewChanged(view);
  const grouping = !several && view.grouping === "computer" ? "workspace" : view.grouping;
  return <Popover>
    <PopoverTrigger asChild><Button variant="ghost" size="icon" className="relative size-7 shrink-0 text-muted-foreground" aria-label="Bot view options" tooltip="Bot view options">
      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
      {changed && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
    </Button></PopoverTrigger>
    <PopoverContent align="end" className="w-72 p-3" aria-label="Bot view options">
      <h3 className="mb-3 text-xs font-medium">View options</h3>
      {several && <div className="mb-3 border-b border-border/60 pb-3">
        <ComputerChecklist computers={computers} hidden={view.hiddenComputers} onChange={(hiddenComputers) => onChange({ hiddenComputers })} /></div>}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 text-xs text-muted-foreground">
        {several && <><span>Offline</span>
          <Select value={view.offline} aria-label="Offline devices" className="h-8 px-2 text-xs" onChange={(event) => onChange({ offline: fields.offline.parse(event.target.value) })}>
            <option value="show">Show offline devices</option><option value="hide">Hide offline devices</option></Select></>}
        <span>Show</span>
        <Select value={view.show} aria-label="Filter bots" className="h-8 px-2 text-xs" onChange={(event) => onChange({ show: fields.show.parse(event.target.value) })}>
          <option value="all">All bots</option><option value="needs-you">Needs you</option><option value="working">Working</option><option value="unread">Unread</option></Select>
        <span>Workspaces</span>
        <Select value={view.workspaces} aria-label="Workspaces to list bots from" className="h-8 px-2 text-xs" onChange={(event) => onChange({ workspaces: fields.workspaces.parse(event.target.value) })}>
          <option value="all">All workspaces</option><option value="chosen">{several ? "Open on each device" : "Open workspace"}</option></Select>
        <span>Group by</span>
        <Select value={grouping} aria-label="Group bots by" className="h-8 px-2 text-xs" onChange={(event) => onChange({ grouping: fields.grouping.parse(event.target.value) })}>
          {several && <option value="computer">Device</option>}<option value="workspace">Workspace</option><option value="activity">Activity</option><option value="none">No grouping</option></Select>
        <span>Sort by</span>
        <Select value={view.sort} aria-label="Sort bots by" className="h-8 px-2 text-xs" onChange={(event) => onChange({ sort: fields.sort.parse(event.target.value) })}>
          <option value="name">Name</option><option value="recent">Recent activity</option></Select>
        <span>Bot work</span>
        <Select value={workThreads.visibility} aria-label="Bots' work threads" className="h-8 px-2 text-xs"
          title="Bots do the work behind each chat reply in their own threads. Hidden threads still appear when they need you."
          onChange={(event) => workThreads.setVisibility(event.target.value === "hidden" ? "hidden" : "visible")}>
          <option value="visible">Show work threads</option><option value="hidden">Hide work threads</option></Select>
      </div>
      <div className="mt-3 border-t border-border/60 pt-2">
        <Button variant="ghost" className="h-7 w-full justify-start px-1 text-xs text-muted-foreground" disabled={!changed}
          onClick={() => onChange({ ...DEFAULT_BOT_LIST_VIEW, folded: view.folded })}>Reset view</Button>
      </div>
    </PopoverContent>
  </Popover>;
}
