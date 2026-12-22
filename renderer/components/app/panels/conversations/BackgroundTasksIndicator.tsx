import { useEffect, useState } from "react";
import { LoaderCircle, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PaneAwareThinkingOrb } from "@/components/app/shared/PaneAwareThinkingOrb";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { backgroundTasksStatus } from "@shared/conversations/backgroundTasks";
import type { BackgroundTasksIndicatorProps } from "@/components/app/types/backgroundTasksIndicator.types";

/** Live background work still running between turns; sits in the composer chrome, not the transcript. */
export function BackgroundTasksIndicator({ tasks, busy = false, onStopTask }: BackgroundTasksIndicatorProps) {
  const status = backgroundTasksStatus(tasks);
  const [stopping, setStopping] = useState<string | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const taskIdsKey = tasks.map((task) => task.id).join("\0");
  useEffect(() => { setError(null); }, [taskIdsKey]);
  if (!status) return null;

  const disabled = busy || stopping !== null;
  const stop = async (taskId?: string): Promise<void> => {
    if (!onStopTask || disabled) return;
    setStopping(taskId ?? "all");
    setError(null);
    try {
      await onStopTask(taskId);
    } catch (cause) {
      setError(readIpcErrorMessage(cause, taskId ? "Could not stop this background task." : "Could not stop background tasks."));
    } finally {
      setStopping(null);
    }
  };

  const singleTask = tasks.length === 1 ? tasks[0] : null;
  return <div role="status" aria-live="polite" className="rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
    <div className="flex items-center justify-between gap-2">
      <p className="flex min-w-0 items-center gap-2">
        <PaneAwareThinkingOrb state="working" size={32} className="shrink-0" aria-hidden />
        <span className="min-w-0 truncate text-shimmer font-medium text-foreground">{status.title}</span>
      </p>
      {onStopTask && <Button type="button" variant="outline" size="sm"
        className="h-7 shrink-0 gap-1.5 px-2 text-xs text-foreground"
        disabled={disabled}
        aria-label={singleTask ? `Stop background task: ${singleTask.description}` : "Stop all background tasks"}
        tooltip={singleTask ? "Stop background task" : "Stop all background tasks"}
        onClick={() => void stop(singleTask ? singleTask.id : undefined)}>
        {stopping === (singleTask ? singleTask.id : "all")
          ? <LoaderCircle className="size-3 motion-safe:animate-spin" aria-hidden="true" />
          : <Square className="size-3 fill-current" aria-hidden="true" />}
        {singleTask ? "Stop" : "Stop all"}
      </Button>}
    </div>
    <ul className="mt-1 space-y-1 pl-8">
      {tasks.map((task) => <li key={task.id} className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 truncate">{task.description}</span>
        {onStopTask && !singleTask && <Button type="button" variant="ghost" size="icon"
          className="size-6 shrink-0 text-muted-foreground hover:text-destructive"
          disabled={disabled}
          aria-label={`Stop background task: ${task.description}`}
          tooltip="Stop background task"
          onClick={() => void stop(task.id)}>
          {stopping === task.id
            ? <LoaderCircle className="size-3 motion-safe:animate-spin" aria-hidden="true" />
            : <Square className="size-2.5 fill-current" aria-hidden="true" />}
        </Button>}
      </li>)}
    </ul>
    {error && <p role="alert" className="mt-1.5 pl-8 text-xs text-destructive">{error}</p>}
  </div>;
}
