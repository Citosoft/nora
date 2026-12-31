export interface CreateWorktreePayload {
  projectId: string;
  branch: string;
  /** Branch or ref the worktree starts from. Omitted means the workspace's main branch. */
  baseRef?: string;
}

export interface WorktreeBaseOptions {
  /** Local branches a worktree can start from. */
  branches: string[];
  /** The branch used when the user does not choose one; null when the repository has no main or master. */
  defaultBase: string | null;
}
