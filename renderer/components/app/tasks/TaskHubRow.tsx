import { CheckCircle2, Circle, Play, Trash2 } from "lucide-react";
import { formatRelativeForgeAge } from "@/components/app/logic/forge-items/hub";
import type { TaskHubRowProps } from "@/components/app/types/tasks/hub.types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TaskDueBadge } from "./TaskDueBadge";
import { TaskSourceBadge } from "./TaskSourceBadge";
import { TaskThreadIndicator } from "./TaskThreadIndicator";
import { TaskWorkflowMenu } from "./TaskWorkflowMenu";

/** Single task row inside the v2 Tasks hub: completion glyph, title, quiet metadata, and unobtrusive actions. */
export function TaskHubRow({
  item,
  nowMs,
  order,
  tone,
  selected,
  isStartingThreads,
  workflowActions,
  onToggleSelection,
  onOpen,
  onOpenThread,
  onStart,
  onToggleComplete,
  onDelete
}: TaskHubRowProps) {
  const { task, sectionTitle, activeThread } = item;
  const age = task.updatedAt ? formatRelativeForgeAge(task.updatedAt, nowMs) : "";

  return (
    <div
      style={{ animationDelay: `${Math.min(order, 8) * 30}ms` }}
      className={cn(
        "pixel-rise-in group flex w-full min-w-0 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40",
        selected && "bg-primary/5"
      )}
    >
      {!task.completed && (
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggleSelection}
          disabled={isStartingThreads}
          aria-label={`Select ${task.title}`}
          className="form-control-surface size-3.5 shrink-0 rounded border accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30"
        />
      )}

      <button
        type="button"
        onClick={() => void onToggleComplete()}
        aria-label={`${task.completed ? "Mark incomplete" : "Mark completed"}: ${task.title}`}
        title={task.completed ? "Mark incomplete" : "Mark completed"}
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          task.completed
            ? "text-emerald-600 dark:text-emerald-400"
            : activeThread
              ? "text-violet-600 dark:text-violet-400"
              : "text-muted-foreground hover:text-foreground"
        )}
      >
        {task.completed ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : <Circle className="size-3.5" aria-hidden="true" />}
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className={cn("block truncate text-[13px] font-medium text-foreground", task.completed && "text-muted-foreground line-through")}>
            {task.title}
          </span>
        </button>
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
          {sectionTitle && <span className="truncate">{sectionTitle}</span>}
          {task.dueDate && (
            <>
              {sectionTitle && <span aria-hidden="true" className="text-muted-foreground/50">·</span>}
              <TaskDueBadge dueDate={task.dueDate} completed={task.completed} variant="label" />
            </>
          )}
          {task.source && (
            <>
              {(sectionTitle || task.dueDate) && <span aria-hidden="true" className="text-muted-foreground/50">·</span>}
              <TaskSourceBadge source={task.source} variant="link" />
            </>
          )}
          {activeThread && (
            <>
              {(sectionTitle || task.dueDate || task.source) && <span aria-hidden="true" className="text-muted-foreground/50">·</span>}
              <TaskThreadIndicator thread={activeThread} onOpenThread={onOpenThread} />
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {!task.completed && workflowActions && (
          <div className="opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            <TaskWorkflowMenu taskTitle={task.title} actions={workflowActions} disabled={isStartingThreads} />
          </div>
        )}
        {!task.completed && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
            disabled={isStartingThreads}
            onClick={() => void onStart()}
            aria-label={`Start ${task.title}`}
            tooltip="Start task"
          >
            <Play className="size-3.5" aria-hidden="true" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 text-muted-foreground opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
          onClick={() => void onDelete()}
          aria-label={`Delete ${task.title}`}
          tooltip="Delete task"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
        {age && (
          <span
            className={cn(
              "ml-1 shrink-0 text-[11px] tabular-nums",
              tone === "attention" ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground/80"
            )}
          >
            {age}
          </span>
        )}
      </div>
    </div>
  );
}
