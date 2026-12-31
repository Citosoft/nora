import { ChevronLeft, ChevronRight, MonitorSmartphone } from "lucide-react";
import { ComputerChecklist } from "@/components/app/panels/bots/list/ComputerChecklist";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { RoutineCalendarToolbarProps, RoutineCalendarView } from "@/components/app/types/routineCalendar.types";

const VIEWS: readonly { id: RoutineCalendarView; label: string }[] = [{ id: "month", label: "Month" }, { id: "week", label: "Week" }, { id: "day", label: "Day" }];

/** Moves through time, switches between month, week and day, and chooses whose routines to show. */
export function RoutineCalendarToolbar({ title, computers, hiddenComputers, onHiddenComputersChange, view, onViewChange, onMove, onToday }: RoutineCalendarToolbarProps) {
  const unit = view === "month" ? "month" : view === "week" ? "week" : "day";
  const listed = computers.filter(({ id }) => !hiddenComputers.includes(id));
  const devices = listed.length === computers.length ? "All devices" : listed.length === 1 ? listed[0].name : `${listed.length} devices`;
  return <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
    <Button type="button" variant="outline" size="sm" onClick={onToday}>Today</Button>
    <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Previous ${unit}`} onClick={() => onMove(-1)}><ChevronLeft className="size-4" aria-hidden="true" /></Button>
    <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Next ${unit}`} onClick={() => onMove(1)}><ChevronRight className="size-4" aria-hidden="true" /></Button>
    <h2 className="text-sm font-semibold" aria-live="polite">{title}</h2>
    {computers.length > 1 && <Popover>
      <PopoverTrigger asChild><Button type="button" variant="outline" size="sm" className="ml-auto max-w-48 gap-1.5" aria-label={`Devices to show: ${devices}`}>
        <MonitorSmartphone className="size-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{devices}</span></Button></PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3" aria-label="Devices to show"><ComputerChecklist computers={computers} hidden={hiddenComputers} onChange={onHiddenComputersChange} /></PopoverContent>
    </Popover>}
    <div role="radiogroup" aria-label="Calendar view" className={cn("flex rounded-md border p-0.5", computers.length < 2 && "ml-auto")}>
      {VIEWS.map((entry) => <button key={entry.id} type="button" role="radio" aria-checked={view === entry.id} onClick={() => onViewChange(entry.id)}
        className={cn("rounded px-2.5 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          view === entry.id ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>{entry.label}</button>)}
    </div>
  </div>;
}
