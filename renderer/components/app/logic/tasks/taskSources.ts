import type { WorkspaceTaskSummary } from "@shared/appTypes";
import type { TaskSourceFilter, TaskSourceSystemCount } from "@/components/app/types/tasks/taskSource.types";

export const ALL_TASK_SOURCES: TaskSourceFilter = { kind: "all" };

/** External systems the tasks came from, most tasks first; tasks created in Nora are not counted. */
export function summarizeTaskSourceSystems(tasks: readonly WorkspaceTaskSummary[]): TaskSourceSystemCount[] {
  const counts = new Map<string, TaskSourceSystemCount>();
  for (const { source } of tasks) {
    if (!source) continue;
    const key = source.system.toLocaleLowerCase();
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, { system: source.system, count: 1 });
  }
  return [...counts.values()].sort((left, right) => right.count - left.count || left.system.localeCompare(right.system));
}

export function matchesTaskSourceFilter(task: WorkspaceTaskSummary, filter: TaskSourceFilter): boolean {
  switch (filter.kind) {
    case "all":
      return true;
    case "nora":
      return task.source === null;
    case "system":
      return task.source?.system.toLocaleLowerCase() === filter.system.toLocaleLowerCase();
  }
}

/** The filter to apply: a system no task comes from any more (all its tasks deleted) falls back to every source. */
export function resolveTaskSourceFilter(filter: TaskSourceFilter, systems: readonly TaskSourceSystemCount[]): TaskSourceFilter {
  if (filter.kind !== "system") return filter;
  const wanted = filter.system.toLocaleLowerCase();
  return systems.some((entry) => entry.system.toLocaleLowerCase() === wanted) ? filter : ALL_TASK_SOURCES;
}

/** Text a search should match for a task besides its title: the origin system and the item's id there. */
export function taskSourceSearchText(task: WorkspaceTaskSummary): string {
  return task.source ? `${task.source.system} ${task.source.externalId ?? ""}` : "";
}

/** Select-friendly encoding of a filter; system names are prefixed so they cannot collide with the fixed options. */
export function encodeTaskSourceFilter(filter: TaskSourceFilter): string {
  return filter.kind === "system" ? `system:${filter.system}` : filter.kind;
}

export function decodeTaskSourceFilter(value: string): TaskSourceFilter {
  if (value === "nora") return { kind: "nora" };
  if (value.startsWith("system:")) return { kind: "system", system: value.slice("system:".length) };
  return ALL_TASK_SOURCES;
}
