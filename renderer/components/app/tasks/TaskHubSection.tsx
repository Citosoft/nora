import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { TaskHubSectionProps } from "@/components/app/types/tasks/hub.types";
import { TaskHubRow } from "./TaskHubRow";

/** A titled group of workspace tasks in one hairline list, capped with a pointer to the sidebar for the rest. */
export function TaskHubSection({
  id,
  title,
  items,
  nowMs,
  tone,
  limit = 6,
  selectedPaths,
  isStartingThreads,
  workflowActionsFor,
  onToggleSelection,
  onOpen,
  onOpenThread,
  onStart,
  onToggleComplete,
  onDelete
}: TaskHubSectionProps) {
  if (!items.length) return null;

  const visible = items.slice(0, limit);
  const hiddenCount = items.length - visible.length;

  return (
    <section aria-labelledby={`tasks-hub-${id}`}>
      <WorkspaceHomeHeading id={`tasks-hub-${id}`} count={items.length} tone={tone === "attention" ? "attention" : undefined}>
        {title}
      </WorkspaceHomeHeading>
      <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
        {visible.map((item, index) => (
          <li key={item.task.path}>
            <TaskHubRow
              item={item}
              nowMs={nowMs}
              order={index}
              tone={tone}
              selected={selectedPaths.has(item.task.path)}
              isStartingThreads={isStartingThreads}
              workflowActions={workflowActionsFor(item.task)}
              onToggleSelection={() => onToggleSelection(item.task.path)}
              onOpen={() => onOpen(item.task.path)}
              onOpenThread={onOpenThread}
              onStart={() => onStart(item.task.path)}
              onToggleComplete={() => onToggleComplete(item.task)}
              onDelete={() => onDelete(item.task.path)}
            />
          </li>
        ))}
      </ul>
      {hiddenCount > 0 && (
        <p className="mt-2 px-1 text-[11px] text-muted-foreground">
          {hiddenCount} more in the sidebar
        </p>
      )}
    </section>
  );
}
