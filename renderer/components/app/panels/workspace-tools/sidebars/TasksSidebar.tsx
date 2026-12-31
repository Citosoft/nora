import { useState } from "react";
import { CheckCircle2, Circle, LoaderCircle, Play, Trash2 } from "lucide-react";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useStartTask } from "@/components/app/hooks/useStartTask";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { resolveTaskCompletionTogglePath } from "@/components/app/logic/appUtils";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { filterBySearchText } from "@/components/app/logic/workspace-navigation/toolSidebars";
import {
  ALL_TASK_SOURCES,
  matchesTaskSourceFilter,
  resolveTaskSourceFilter,
  summarizeTaskSourceSystems,
  taskSourceSearchText
} from "@/components/app/logic/tasks/taskSources";
import { TaskDueBadge } from "@/components/app/tasks/TaskDueBadge";
import { TaskSourceBadge } from "@/components/app/tasks/TaskSourceBadge";
import { TaskSourceFilterSelect } from "@/components/app/tasks/TaskSourceFilterSelect";
import type { TaskSourceFilter } from "@/components/app/types/tasks/taskSource.types";
import type { TasksSidebarProps } from "@/components/app/types/toolSidebars.types";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Tasks mode in the main sidebar: Open and Done task list with completion toggle and quick open. */
export function TasksSidebar({ projectId, query, collapsed }: TasksSidebarProps) {
  const { taskCenterProps, workspaceSessionPanelProps } = useAppMainCenterContent();
  const { fileEditorState, onCloseFileEditorTab } = workspaceSessionPanelProps;
  const { openTool } = useWorkspaceNavigation();
  const { view, updateView } = useWorkspaceView(projectId);
  const { startingTaskPath, startTask } = useStartTask(projectId);
  const [bucket, setBucket] = useState<"open" | "done">("open");
  const [error, setError] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<TaskSourceFilter>(ALL_TASK_SOURCES);

  if (collapsed) return <div className="min-h-0 flex-1" />;

  const state = taskCenterProps.workspaceTasks[projectId];
  const allTasks = state?.tasks ?? [];
  const sourceSystems = summarizeTaskSourceSystems(allTasks);
  const activeSourceFilter = resolveTaskSourceFilter(sourceFilter, sourceSystems);
  const openTasks = allTasks.filter((task) => !task.completed);
  const doneTasks = allTasks.filter((task) => task.completed);
  const visible = filterBySearchText(
    (bucket === "open" ? openTasks : doneTasks).filter((task) => matchesTaskSourceFilter(task, activeSourceFilter)),
    query,
    (task) => `${task.title} ${taskSourceSearchText(task)}`
  );
  const openTaskPaths = new Set(
    (fileEditorState?.tabs ?? [])
      .filter((tab) => tab.projectId === projectId)
      .map((tab) => tab.path)
  );

  return (
    <section aria-label="Workspace tasks" className="flex min-h-0 w-full flex-1 flex-col">
      <Tabs
        value={bucket}
        onValueChange={(value) => {
          if (value === "open" || value === "done") {
            setError(null);
            setBucket(value);
          }
        }}
        className="shrink-0 px-3 pb-2"
      >
        <TabsList className="w-full">
          <TabsTrigger value="open" className="flex-1 justify-center">
            Open
            {openTasks.length > 0 && <span className="text-[11px] tabular-nums opacity-70">{openTasks.length}</span>}
          </TabsTrigger>
          <TabsTrigger value="done" className="flex-1 justify-center">
            Done
            {doneTasks.length > 0 && <span className="text-[11px] tabular-nums opacity-70">{doneTasks.length}</span>}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <TaskSourceFilterSelect systems={sourceSystems} value={activeSourceFilter} onChange={setSourceFilter} className="mx-3 mb-2 w-auto shrink-0" />
      {(error || state?.errorMessage) && (
        <p role="alert" className="px-3 pb-2 text-xs text-destructive">
          {error ?? state?.errorMessage}
        </p>
      )}
      <nav aria-label={bucket === "open" ? "Open tasks" : "Completed tasks"} className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        {visible.length > 0 ? (
          <ul className="space-y-0.5">
            {visible.map((task) => {
              const active = view.taskPath === task.path && openTaskPaths.has(task.path);
              const isStarting = startingTaskPath === task.path;
              return (
              <li
                key={task.path}
                className={`group flex items-center rounded-md ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"}`}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-1 size-6 shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label={task.completed ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`}
                  onClick={() => {
                    const nextPath = resolveTaskCompletionTogglePath(task.path, task.completed);
                    setError(null);
                    void taskCenterProps
                      .onToggleTaskComplete(projectId, task.path, nextPath)
                      .then(() => {
                        if (view.taskPath === task.path) {
                          updateView({ taskPath: nextPath });
                        }
                      })
                      .catch(() => setError("Task could not be updated."));
                  }}
                >
                  {task.completed ? (
                    <CheckCircle2 className="size-3.5 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Circle className="size-3.5" aria-hidden="true" />
                  )}
                </Button>
                <button
                  type="button"
                  title={task.path}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    updateView({ taskPath: task.path });
                    taskCenterProps.onOpenTask(projectId, task.path);
                    openTool(projectId, "tasks");
                  }}
                  className="flex h-8 min-w-0 flex-1 items-center rounded-md px-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className={`min-w-0 flex-1 truncate ${task.completed ? "line-through opacity-70" : ""}`}>{task.title}</span>
                  {task.dueDate && <TaskDueBadge dueDate={task.dueDate} completed={task.completed} variant="icon" className="ml-1.5" />}
                  {task.source && <TaskSourceBadge source={task.source} variant="icon" className="ml-1.5" />}
                </button>
                {!task.completed && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className={`size-6 shrink-0 text-muted-foreground hover:text-foreground focus-visible:opacity-100 ${isStarting ? "opacity-100" : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"}`}
                    disabled={startingTaskPath !== null}
                    aria-label={`Start ${task.title}`}
                    tooltip="Start task"
                    onClick={() => {
                      setError(null);
                      void startTask({ path: task.path, title: task.title }).catch((cause: unknown) =>
                        setError(readIpcErrorMessage(cause, "Task could not be started."))
                      );
                    }}
                  >
                    {isStarting ? (
                      <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
                    ) : (
                      <Play className="size-3.5" aria-hidden="true" />
                    )}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mr-1 size-6 shrink-0 text-muted-foreground opacity-0 hover:text-destructive focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100"
                  aria-label={`Delete ${task.title}`}
                  tooltip="Delete task"
                  onClick={() => {
                    setError(null);
                    void taskCenterProps.onDeleteTask(projectId, task.path)
                      .then(() => {
                        if (openTaskPaths.has(task.path)) {
                          onCloseFileEditorTab(task.path);
                        }
                        if (view.taskPath === task.path) {
                          updateView({ taskPath: null });
                        }
                      })
                      .catch(() => setError("Task could not be deleted."));
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-2 py-3 text-xs text-muted-foreground">
            {state?.isLoading ? "Loading tasks…" : query.trim() ? "No matching tasks." : bucket === "open" ? "No open tasks." : "No completed tasks."}
          </p>
        )}
      </nav>
    </section>
  );
}
