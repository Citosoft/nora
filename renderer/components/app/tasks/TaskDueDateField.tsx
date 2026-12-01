import { X } from "lucide-react";
import { normalizeTaskDueDate } from "@shared/tasks/taskDueDate";
import type { TaskDueDateFieldProps } from "@/components/app/types/tasks/taskSource.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Sets or clears a task's due date; the change is written into the task's frontmatter and saved with the task. */
export function TaskDueDateField({ dueDate, disabled, onChange }: TaskDueDateFieldProps) {
  return (
    <span className="inline-flex items-center gap-1">
      <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        Due
        <Input
          type="date"
          value={dueDate ?? ""}
          disabled={disabled}
          onChange={(event) => onChange(normalizeTaskDueDate(event.target.value))}
          className="h-6 w-[8.5rem] px-1.5 text-xs"
          aria-label="Due date"
        />
      </label>
      {dueDate && (
        <Button type="button" variant="ghost" size="icon" className="size-6 text-muted-foreground" disabled={disabled}
          onClick={() => onChange(null)} aria-label="Clear due date" tooltip="Clear due date">
          <X className="size-3" aria-hidden="true" />
        </Button>
      )}
    </span>
  );
}
