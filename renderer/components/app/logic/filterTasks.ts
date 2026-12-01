import type { WorkspaceTaskSummary } from "@shared/appTypes";
import { matchesTaskSourceFilter, taskSourceSearchText } from "@/components/app/logic/tasks/taskSources";
import type { TaskStatusFilter } from "@/components/app/types/taskCenter.types";
import type { TaskSourceFilter } from "@/components/app/types/tasks/taskSource.types";

export function filterTasks(
  tasks: WorkspaceTaskSummary[],
  query: string,
  status: TaskStatusFilter,
  source: TaskSourceFilter
): WorkspaceTaskSummary[] {
  const search = query.trim().toLocaleLowerCase();
  return tasks.filter((task) => {
    const matchesStatus = status === "all" || task.completed === (status === "completed");
    return matchesStatus && matchesTaskSourceFilter(task, source) && (!search || `${task.title}\n${task.path}\n${taskSourceSearchText(task)}`.toLocaleLowerCase().includes(search));
  });
}
