import type { TaskSource } from "@shared/types/tasks/taskSource.types";

/** Which tasks to show by origin: every task, only tasks created in Nora, or only tasks from one external system. */
export type TaskSourceFilter = { kind: "all" } | { kind: "nora" } | { kind: "system"; system: string };

/** An external system that tasks on the board came from, with how many tasks it accounts for. */
export interface TaskSourceSystemCount {
  system: string;
  count: number;
}

export interface TaskSourceBadgeProps {
  source: TaskSource;
  /** `icon`: logo only (dense rows); `label`: logo and system name; `link`: label that opens the item in its system. */
  variant: "icon" | "label" | "link";
  className?: string;
}

export interface TaskSourceFilterSelectProps {
  systems: readonly TaskSourceSystemCount[];
  value: TaskSourceFilter;
  onChange(value: TaskSourceFilter): void;
  className?: string;
}

export interface TaskDueBadgeProps {
  dueDate: string;
  /** Completed tasks show their due date without overdue or due-soon emphasis. */
  completed: boolean;
  /** `icon`: calendar glyph only, coloured by urgency (dense rows); `label`: glyph and relative wording. */
  variant: "icon" | "label";
  className?: string;
}

export interface TaskDueDateFieldProps {
  dueDate: string | null;
  disabled: boolean;
  onChange(dueDate: string | null): void;
}
