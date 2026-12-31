import { ArrowLeft, CheckCircle2, Circle, LoaderCircle, Play, RotateCcw, Save } from "lucide-react";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { TaskDueBadge } from "@/components/app/tasks/TaskDueBadge";
import { TaskSourceBadge } from "@/components/app/tasks/TaskSourceBadge";
import { TaskThreadIndicator } from "@/components/app/tasks/TaskThreadIndicator";
import { TaskWorkflowMenu } from "@/components/app/tasks/TaskWorkflowMenu";
import type { TaskDetailHeaderProps } from "@/components/app/types/tasks/detailHeader.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Compact action bar above a task document: navigation, status, metadata, workflows, and Start task. */
export function TaskDetailHeader({
  title,
  completed,
  dueDate,
  source,
  activeThread,
  isLoading,
  isSaving,
  isDirty,
  isStarting,
  errorMessage,
  workflowActions,
  onBack,
  onToggleComplete,
  onStart,
  onOpenThread,
  onSave,
  onRevert
}: TaskDetailHeaderProps) {
  const isBusy = isLoading || isSaving;
  const hasMetadata = Boolean(dueDate || source || activeThread);

  return (
    <header className="shrink-0 border-b border-border/50 bg-background px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
            aria-label="Back to tasks"
            tooltip="Back to tasks"
            onClick={onBack}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(
              "size-7 shrink-0",
              completed ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground hover:text-foreground"
            )}
            disabled={isBusy}
            aria-label={completed ? `Mark ${title} incomplete` : `Mark ${title} complete`}
            tooltip={completed ? "Mark incomplete" : "Mark completed"}
            onClick={onToggleComplete}
          >
            {completed ? (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            ) : (
              <Circle className="size-4" aria-hidden="true" />
            )}
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h1
                className={cn(
                  "truncate text-sm font-medium text-foreground",
                  completed && "text-muted-foreground line-through"
                )}
                title={title}
              >
                {title}
              </h1>
              {completed && (
                <Badge
                  variant="outline"
                  className="shrink-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                >
                  Completed
                </Badge>
              )}
            </div>
            {hasMetadata && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {dueDate && <TaskDueBadge dueDate={dueDate} completed={completed} variant="label" />}
                {source && <TaskSourceBadge source={source} variant="link" />}
                {activeThread && <TaskThreadIndicator thread={activeThread} onOpenThread={onOpenThread} />}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isDirty && (
            <>
              <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={onRevert}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Revert
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy}
                tooltip={<KeybindingTooltip label="Save" commandId="save-document" />}
                onClick={onSave}
              >
                {isSaving ? (
                  <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-3.5" aria-hidden="true" />
                )}
                Save
              </Button>
            </>
          )}
          {!completed && workflowActions && (
            <TaskWorkflowMenu taskTitle={title} actions={workflowActions} disabled={isBusy || isStarting} />
          )}
          {!completed && (
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={isBusy || isStarting}
              onClick={onStart}
            >
              {isStarting ? (
                <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-3.5" aria-hidden="true" />
              )}
              {isStarting ? "Starting…" : "Start task"}
            </Button>
          )}
        </div>
      </div>

      {errorMessage && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {errorMessage}
        </p>
      )}
    </header>
  );
}
