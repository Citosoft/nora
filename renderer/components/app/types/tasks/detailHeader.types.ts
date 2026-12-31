import type { TaskSource } from "@shared/types/tasks/taskSource.types";
import type { TaskWorkflowActions } from "@/components/app/types/taskCenter.types";
import type { ActiveTaskThread } from "@/components/app/types/taskThreads.types";

export interface TaskDetailHeaderProps {
  title: string;
  completed: boolean;
  dueDate: string | null;
  source: TaskSource | null;
  activeThread: ActiveTaskThread | null;
  isLoading: boolean;
  isSaving: boolean;
  isDirty: boolean;
  isStarting: boolean;
  errorMessage: string | null;
  workflowActions: TaskWorkflowActions | null;
  onBack: () => void;
  onToggleComplete: () => void;
  onStart: () => void;
  onOpenThread: (conversationId: string) => void;
  onSave: () => void;
  onRevert: () => void;
}
