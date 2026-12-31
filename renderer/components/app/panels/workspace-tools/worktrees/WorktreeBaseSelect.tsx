import { Select } from "@/components/ui/select";
import type { WorktreeBaseSelectProps } from "@/components/app/types/worktreeCreation.types";
import { CURRENT_WORKTREE_BASE } from "@shared/worktreeBase";

/** Chooses the branch a new worktree starts from; main unless the user picks otherwise. */
export function WorktreeBaseSelect({ choice, disabled, className }: WorktreeBaseSelectProps) {
  const { options, baseRef, select } = choice;
  const defaultBase = options?.defaultBase ?? CURRENT_WORKTREE_BASE;
  const branches = options?.branches ?? [];
  const value = baseRef ?? defaultBase;
  return <Select value={value} aria-label="Start from branch" disabled={disabled || !options} className={className}
    onChange={(event) => select(event.target.value)}>
    {options && !options.defaultBase && <option value={CURRENT_WORKTREE_BASE}>Current checkout (HEAD)</option>}
    {options === null && <option value={value}>Loading branches…</option>}
    {branches.map((branch) => <option key={branch} value={branch}>{branch}{branch === options?.defaultBase ? " (default)" : ""}</option>)}
  </Select>;
}
