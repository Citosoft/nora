import type { WorkspaceSpecSummary, WorkspaceTaskSummary } from "@shared/appTypes";
import type { ActiveTaskThread } from "@/components/app/types/taskThreads.types";
import type { TaskWorkflowActions } from "@/components/app/types/taskCenter.types";
import type { WorkspaceHubCountEntry, WorkspaceHubTone } from "@/components/app/types/workspace-hub/hub.types";

export interface TaskHubItem {
  task: WorkspaceTaskSummary;
  sectionTitle: string;
  activeThread: ActiveTaskThread | null;
}

export interface TaskHubModel {
  stats: {
    total: number;
    openCount: number;
    inProgressCount: number;
    completedCount: number;
    completionPercent: number;
    recentCount: number;
    staleCount: number;
    overdueCount: number;
  };
  inProgressItems: TaskHubItem[];
  upNextItems: TaskHubItem[];
  /** Open tasks that are overdue or due within a week, soonest first; also listed in their usual group. */
  dueSoonItems: TaskHubItem[];
  staleItems: TaskHubItem[];
  recentlyCompletedItems: TaskHubItem[];
  bySection: WorkspaceHubCountEntry[];
}

export interface TaskHubOpenTab {
  path: string;
  title: string;
}

export interface TaskHubRowProps {
  item: TaskHubItem;
  nowMs: number;
  order: number;
  tone?: WorkspaceHubTone;
  selected: boolean;
  isStartingThreads: boolean;
  workflowActions: TaskWorkflowActions | null;
  onToggleSelection(): void;
  onOpen(): void;
  onOpenThread(conversationId: string): void;
  onStart(): Promise<void>;
  onToggleComplete(): Promise<void>;
  onDelete(): Promise<void>;
}

export interface TaskHubSectionProps {
  id: string;
  title: string;
  items: readonly TaskHubItem[];
  nowMs: number;
  tone?: WorkspaceHubTone;
  limit?: number;
  selectedPaths: ReadonlySet<string>;
  isStartingThreads: boolean;
  workflowActionsFor(task: WorkspaceTaskSummary): TaskWorkflowActions | null;
  onToggleSelection(taskPath: string): void;
  onOpen(taskPath: string): void;
  onOpenThread(conversationId: string): void;
  onStart(taskPath: string): Promise<void>;
  onToggleComplete(task: WorkspaceTaskSummary): Promise<void>;
  onDelete(taskPath: string): Promise<void>;
}

export interface TaskHubSpecsCardProps {
  specs: readonly WorkspaceSpecSummary[];
  onGenerateFromSpec(specPath: string): void;
}
