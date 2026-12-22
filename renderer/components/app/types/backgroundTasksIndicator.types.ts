import type { BackgroundTask } from "@shared/types/conversation/contracts.types";

export interface BackgroundTasksIndicatorProps {
  tasks: readonly BackgroundTask[];
  busy?: boolean;
  /** Stops one background task by ID, or every live background task when omitted. */
  onStopTask?: (taskId?: string) => Promise<void>;
}
