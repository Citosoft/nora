import type { WorktreeBaseOptions } from "./types/worktreeCreation.types";

/** Stored on a planned worktree until creation resolves it to a real ref. */
export const DEFAULT_WORKTREE_BASE = "DEFAULT";

/** Starts a worktree from whatever the workspace has checked out. */
export const CURRENT_WORKTREE_BASE = "HEAD";

const DEFAULT_BASE_CANDIDATES = ["main", "master"] as const;

/** New worktrees branch from the repository's main line, never from whatever the workspace happens to have checked out. */
export function pickDefaultWorktreeBase(branches: readonly string[]): string | null {
  return DEFAULT_BASE_CANDIDATES.find((candidate) => branches.includes(candidate)) ?? null;
}

export function buildWorktreeBaseOptions(branches: readonly string[]): WorktreeBaseOptions {
  return { branches: [...branches], defaultBase: pickDefaultWorktreeBase(branches) };
}
