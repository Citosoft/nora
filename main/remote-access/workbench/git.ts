import { resolveGitTrackingBranch } from "@main/helpers/gitTrackingBranch";
import type { WorkspaceTarget } from "@main/types/internal.types";
import type { WorkbenchOperations } from "@main/types/remote-access/workbench.types";
import type { ChangeEntry } from "@shared/appTypes";
import { WORKBENCH_LIMITS } from "@shared/remote-access/workbench";
import type { CheckoutChanges } from "@shared/types/remote-access/workbench.types";

export const summarizeFile = ({ path, status, additions, deletions }: ChangeEntry): CheckoutChanges["files"][number] => ({ path, status, additions, deletions });

async function readTracking(git: WorkbenchOperations, target: WorkspaceTarget, branch: string): Promise<{ upstream: string | null; ahead: number; behind: number }> {
  const none = { upstream: null, ahead: 0, behind: 0 };
  try {
    const tracking = await resolveGitTrackingBranch(target, git.execGit, branch);
    if (!tracking) return none;
    const { stdout } = await git.execGit(target, ["rev-list", "--left-right", "--count", `${tracking.ref}...HEAD`]);
    const [behind = 0, ahead = 0] = stdout.trim().split(/\s+/).map(Number);
    return { upstream: tracking.ref, ahead: ahead || 0, behind: behind || 0 };
  } catch { return none; }
}

/** Everything the changes column shows except the diffs, which are read one at a time. */
export async function readCheckoutChanges(git: WorkbenchOperations, target: WorkspaceTarget): Promise<CheckoutChanges> {
  // A repository without a commit has no HEAD to read.
  const [changes, branch, branches, commits] = await Promise.all([git.readChanges(target), git.readBranch(target).catch(() => null),
    git.readBranches(target).catch(() => []), git.readHistory(target).catch(() => [])]);
  const { upstream, ahead, behind } = branch ? await readTracking(git, target, branch) : { upstream: null, ahead: 0, behind: 0 };
  return { git: { branch, upstream, ahead, behind, branches, commits }, files: changes.slice(0, WORKBENCH_LIMITS.changes).map(summarizeFile), truncated: changes.length > WORKBENCH_LIMITS.changes };
}

/** What Git said went wrong, without the command that was run. */
export function gitFailure(error: unknown): string | null {
  const stderr = error instanceof Error && "stderr" in error && typeof error.stderr === "string" ? error.stderr : "";
  const lines = stderr.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("hint:"));
  const fatal = lines.filter((line) => /^(fatal|error|remote):/i.test(line));
  const text = (fatal.length ? fatal : lines.slice(-3)).join("\n");
  return text ? text.slice(0, 1_000) : null;
}
