import { decodeTaskSourceFilter, encodeTaskSourceFilter } from "@/components/app/logic/tasks/taskSources";
import type { TaskSourceFilterSelectProps } from "@/components/app/types/tasks/taskSource.types";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Filters tasks by origin; rendered only when some tasks came from another system. */
export function TaskSourceFilterSelect({ systems, value, onChange, className }: TaskSourceFilterSelectProps) {
  if (systems.length === 0) return null;
  return (
    <Select
      value={encodeTaskSourceFilter(value)}
      aria-label="Filter tasks by source"
      className={cn("h-7 px-2 text-xs", className)}
      onChange={(event) => onChange(decodeTaskSourceFilter(event.target.value))}
    >
      <option value="all">All sources</option>
      <option value="nora">Created in Nora</option>
      {systems.map((entry) => (
        <option key={entry.system} value={encodeTaskSourceFilter({ kind: "system", system: entry.system })}>
          {entry.system} ({entry.count})
        </option>
      ))}
    </Select>
  );
}
