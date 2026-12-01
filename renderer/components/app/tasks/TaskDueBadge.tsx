import { CalendarClock } from "lucide-react";
import { localDateKey } from "@shared/tasks/taskDueDate";
import { describeTaskDue } from "@/components/app/logic/tasks/taskDue";
import type { TaskDueBadgeProps } from "@/components/app/types/tasks/taskSource.types";
import { cn } from "@/lib/utils";

const TONE_CLASS_NAMES = {
  overdue: "text-destructive",
  today: "text-amber-600 dark:text-amber-400",
  soon: "text-foreground",
  later: "text-muted-foreground"
} as const;

/** A task's due date, relative to today and coloured by urgency. */
export function TaskDueBadge({ dueDate, completed, variant, className }: TaskDueBadgeProps) {
  // Read at render rather than from a per-row timer: the day only changes at midnight, and lists re-render often.
  const due = describeTaskDue(dueDate, localDateKey(Date.now()));
  const tone = completed ? "text-muted-foreground" : TONE_CLASS_NAMES[due.status];
  const description = `${due.label} (${due.fullDate})`;
  if (variant === "icon") {
    if (completed || due.status === "later") return null;
    return (
      <span className={cn("inline-flex shrink-0", tone, className)} role="img" aria-label={description} title={description}>
        <CalendarClock className="size-3.5" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs", tone, !completed && due.status === "overdue" && "font-medium", className)} title={due.fullDate}>
      <CalendarClock className="size-3 shrink-0" aria-hidden="true" />
      {completed ? `Due ${due.fullDate}` : due.label}
    </span>
  );
}
