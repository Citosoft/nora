import { buildWorkspaceTaskSectionGroups } from "@/components/app/logic/taskBoardUtils";
import { taskThreadKey } from "@/components/app/logic/taskThreads";
import type { TaskHubItem, TaskHubModel } from "@/components/app/types/tasks/hub.types";
import type { ActiveTaskThread } from "@/components/app/types/taskThreads.types";
import type { WorkspaceHubCountEntry, WorkspaceHubStat } from "@/components/app/types/workspace-hub/hub.types";
import type { WorkspaceTaskBoard, WorkspaceTaskSummary } from "@shared/appTypes";
import { localDateKey, taskDueStatus } from "@shared/tasks/taskDueDate";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_WINDOW_MS = 7 * DAY_MS;
const STALE_TASK_WINDOW_MS = 14 * DAY_MS;

function parseUpdatedMs(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortByRecentlyUpdated(items: readonly TaskHubItem[]): TaskHubItem[] {
  return [...items].sort((left, right) => {
    const diff = parseUpdatedMs(right.task.updatedAt) - parseUpdatedMs(left.task.updatedAt);
    return diff !== 0 ? diff : left.task.title.localeCompare(right.task.title);
  });
}

export function buildTaskHubModel(input: {
  projectId: string;
  tasks: readonly WorkspaceTaskSummary[];
  board: WorkspaceTaskBoard;
  activeTaskThreads: ReadonlyMap<string, ActiveTaskThread>;
  nowMs: number;
}): TaskHubModel {
  const openTasks = input.tasks.filter((task) => !task.completed);
  const completedTasks = input.tasks.filter((task) => task.completed);

  const openGroups = buildWorkspaceTaskSectionGroups(openTasks, input.board);
  const completedGroups = buildWorkspaceTaskSectionGroups(completedTasks, input.board);

  const inProgressItems: TaskHubItem[] = [];
  const upNextItems: TaskHubItem[] = [];
  const staleItems: TaskHubItem[] = [];
  const dueSoonItems: TaskHubItem[] = [];
  const today = localDateKey(input.nowMs);
  let overdueCount = 0;
  const bySection: WorkspaceHubCountEntry[] = [];
  let recentCount = 0;

  for (const group of openGroups) {
    if (group.tasks.length > 0) {
      bySection.push({
        key: group.section.id,
        label: group.section.title,
        count: group.tasks.length
      });
    }
    for (const task of group.tasks) {
      const activeThread = input.activeTaskThreads.get(taskThreadKey(input.projectId, task.path)) ?? null;
      const updatedMs = parseUpdatedMs(task.updatedAt);
      const ageMs = updatedMs > 0 ? Math.max(0, input.nowMs - updatedMs) : 0;
      const isRecent = updatedMs > 0 && ageMs <= RECENT_WINDOW_MS;
      const isStale = updatedMs > 0 && ageMs > STALE_TASK_WINDOW_MS;

      if (isRecent) {
        recentCount += 1;
      }

      const item: TaskHubItem = {
        task,
        sectionTitle: group.section.title,
        activeThread
      };

      const dueStatus = task.dueDate ? taskDueStatus(task.dueDate, today) : null;
      if (dueStatus === "overdue") overdueCount += 1;
      if (dueStatus && dueStatus !== "later") dueSoonItems.push(item);

      if (activeThread) {
        inProgressItems.push(item);
      } else if (isStale) {
        staleItems.push(item);
      } else {
        upNextItems.push(item);
      }
    }
  }

  const completedItems: TaskHubItem[] = completedGroups.flatMap((group) =>
    group.tasks.map((task) => ({
      task,
      sectionTitle: group.section.title,
      activeThread: null
    }))
  );

  const total = input.tasks.length;
  const openCount = openTasks.length;
  const completedCount = completedTasks.length;
  const completionPercent = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  return {
    stats: {
      total,
      openCount,
      inProgressCount: inProgressItems.length,
      completedCount,
      completionPercent,
      recentCount,
      staleCount: staleItems.length,
      overdueCount
    },
    inProgressItems,
    upNextItems,
    dueSoonItems: dueSoonItems.sort((left, right) =>
      (left.task.dueDate ?? "").localeCompare(right.task.dueDate ?? "") || left.task.title.localeCompare(right.task.title)),
    staleItems: sortByRecentlyUpdated(staleItems),
    recentlyCompletedItems: sortByRecentlyUpdated(completedItems),
    bySection: bySection.sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
  };
}

export function buildTaskHubStats(model: TaskHubModel): WorkspaceHubStat[] {
  const { total, openCount, inProgressCount, completedCount, completionPercent, recentCount, staleCount, overdueCount } = model.stats;
  const dueSoonCount = model.dueSoonItems.length;
  return [
    {
      id: "open",
      label: "Open tasks",
      value: openCount,
      hint: total > 0 ? `${total} total in workspace` : "Ready for your first task"
    },
    {
      id: "in-progress",
      label: "In progress",
      value: inProgressCount,
      hint:
        inProgressCount === 1
          ? "1 active agent thread"
          : inProgressCount > 1
            ? `${inProgressCount} active agent threads`
            : "No active threads"
    },
    {
      id: "completed",
      label: "Completed",
      value: completedCount,
      hint: total > 0 ? `${completionPercent}% complete` : "None finished yet"
    },
    overdueCount > 0
      ? {
          id: "overdue",
          label: "Overdue",
          value: overdueCount,
          hint: dueSoonCount > overdueCount ? `${dueSoonCount - overdueCount} more due this week` : "Past their due date",
          tone: "attention"
        }
      : staleCount > 0
      ? {
          id: "stale",
          label: "Stale (>14d)",
          value: staleCount,
          hint: `${recentCount} updated this week`,
          tone: "attention"
        }
      : {
          id: "recent",
          label: "Updated (7d)",
          value: recentCount,
          hint: "Recent task activity"
        }
  ];
}
