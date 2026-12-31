import type { ProjectSummary, WorktreeBaseOptions } from "@shared/appTypes";

export interface CreateWorktreeDialogProps {
  project: ProjectSummary;
  onClose(): void;
}

export interface WorktreeBaseChoice {
  /** Null while the branch list is loading. */
  options: WorktreeBaseOptions | null;
  /** The branch the user picked; null leaves the choice to the default (main). */
  baseRef: string | null;
  select(baseRef: string): void;
}

export interface WorktreeBaseSelectProps {
  choice: WorktreeBaseChoice;
  disabled?: boolean;
  className?: string;
}
