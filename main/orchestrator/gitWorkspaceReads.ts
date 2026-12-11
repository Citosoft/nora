import type { ChangeEntry, CommitHistoryEntry } from "@shared/appTypes";
import type { WorkspaceGitExec, WorkspaceTarget } from "../types/internal.types";
import { countDiffLines, mapCommitChangeStatus } from "./changeDiffUtils";
import { getExecStdout } from "./execErrors";
import { mapInBatches, splitNulRecords, splitPatchByFile } from "./gitBranchChanges";
import { parseForgeRepoSummary } from "./forgeRepoParse";
import { resolveGitTrackingBranch } from "../helpers/gitTrackingBranch";

/** Whole-tree patches can be large; this matches the branch-diff reader's ceiling. */
const TRACKED_PATCH_MAX_BUFFER = 32 * 1024 * 1024;

const getWorkspaceForgeRepo = async (
  target: WorkspaceTarget,
  execGit: WorkspaceGitExec,
  options: { gitlabHost?: string | null } = {}
) => {
  const { stdout: remotesStdout } = await execGit(target, ["remote"]);
  const remotes = remotesStdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let firstSupportedRepo: ReturnType<typeof parseForgeRepoSummary> = null;

  for (const remote of remotes) {
    const { stdout: remoteUrlStdout } = await execGit(target, ["remote", "get-url", remote]);
    const repo = parseForgeRepoSummary(remoteUrlStdout.trim(), options);
    if (!repo) {
      continue;
    }
    if (remote === "origin") {
      return repo;
    }
    firstSupportedRepo ??= repo;
  }

  return firstSupportedRepo;
};

const commitWorkspaceChanges = async (
  target: WorkspaceTarget,
  message: string,
  selectedPaths: string[] | null,
  execGit: WorkspaceGitExec
): Promise<void> => {
  const { stdout } = await execGit(target, ["status", "--short"]);
  if (!stdout.trim()) {
    throw new Error("There are no changes to commit.");
  }

  if (selectedPaths && selectedPaths.length > 0) {
    await execGit(target, ["add", "-A", "--", ...selectedPaths]);
  } else {
    await execGit(target, ["add", "-A"]);
  }

  const { stdout: stagedStdout } = await execGit(target, ["diff", "--cached", "--name-only"]);
  if (!stagedStdout.trim()) {
    throw new Error("There are no staged changes to commit.");
  }

  await execGit(target, ["commit", "-m", message]);
};

const pushWorkspaceChanges = async (target: WorkspaceTarget, execGit: WorkspaceGitExec): Promise<void> => {
  let pushArgs = ["push"];
  try {
    await execGit(target, ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"]);
  } catch {
    const { stdout: branchStdout } = await execGit(target, ["rev-parse", "--abbrev-ref", "HEAD"]);
    const branch = branchStdout.trim();
    const { stdout: remotesStdout } = await execGit(target, ["remote"]);
    const remotes = remotesStdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const remote = remotes.includes("origin") ? "origin" : remotes[0];
    if (!remote) {
      throw new Error("This repository has no git remote configured.");
    }
    pushArgs = ["push", "--set-upstream", remote, branch];
  }

  await execGit(target, pushArgs);
};

const pullWorkspaceChanges = async (target: WorkspaceTarget, execGit: WorkspaceGitExec): Promise<void> => {
  const branch = await readCurrentBranch(target, execGit);
  const trackingBranch = await resolveGitTrackingBranch(target, execGit, branch);
  if (!trackingBranch) {
    throw new Error(`No remote branch was found for ${branch}.`);
  }
  await execGit(target, [
    "pull",
    "--no-rebase",
    "--no-edit",
    trackingBranch.remoteName,
    trackingBranch.remoteBranch
  ]);
};

const discardWorkspaceChange = async (
  target: WorkspaceTarget,
  relativePath: string,
  gitStatus: string,
  execGit: WorkspaceGitExec
): Promise<void> => {
  if (gitStatus.trim() === "??") {
    await execGit(target, ["clean", "-f", "--", relativePath]);
    return;
  }

  await execGit(target, ["restore", "--source=HEAD", "--staged", "--worktree", "--", relativePath]);
};

const readCurrentBranch = async (target: WorkspaceTarget, execGit: WorkspaceGitExec): Promise<string> => {
  const { stdout } = await execGit(target, ["rev-parse", "--abbrev-ref", "HEAD"]);
  return stdout.trim();
};

/**
 * Unstaged patches for every tracked file come from one `git diff`; `--name-only -z` shares its configuration, so
 * its paths align by position with the patch chunks. Only untracked files (no index entry to diff) cost a process
 * each, in small batches. This keeps a refresh across many worktrees from spawning a process per changed file.
 */
const readTrackedPatches = async (target: WorkspaceTarget, execGit: WorkspaceGitExec): Promise<Map<string, string>> => {
  const patches = new Map<string, string>();
  try {
    const [names, patch] = await Promise.all([
      execGit(target, ["diff", "--name-only", "-z", "--no-renames", "--no-ext-diff"]).then((result) => result.stdout),
      execGit(target, ["diff", "--no-color", "--no-renames", "--no-ext-diff"], TRACKED_PATCH_MAX_BUFFER).then((result) => result.stdout)
    ]);
    const paths = splitNulRecords(names);
    const chunks = splitPatchByFile(patch);
    if (paths.length === chunks.length) {
      paths.forEach((path, index) => patches.set(path, chunks[index]));
    }
  } catch {
    // Entries without a patch report "No diff output available", matching a failed per-file read.
  }
  return patches;
};

const readUntrackedPatch = async (target: WorkspaceTarget, path: string, execGit: WorkspaceGitExec): Promise<string> => {
  try {
    return (await execGit(target, ["diff", "--no-index", "--", "/dev/null", path])).stdout;
  } catch (error: unknown) {
    return getExecStdout(error);
  }
};

const readGitChanges = async (target: WorkspaceTarget, execGit: WorkspaceGitExec): Promise<ChangeEntry[]> => {
  const { stdout: statusStdout } = await execGit(target, ["status", "--short"]);

  const entries = statusStdout
    .split("\n")
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .map((line) => {
      const rawPath = line.slice(3).trim();
      return {
        status: line.slice(0, 2).trim() || "?",
        path: rawPath.includes(" -> ") ? rawPath.split(" -> ").at(-1) ?? rawPath : rawPath
      };
    });
  if (!entries.length) {
    return [];
  }

  const trackedPatches = entries.some((entry) => entry.status !== "??") ? await readTrackedPatches(target, execGit) : new Map<string, string>();
  return mapInBatches(entries, async ({ status, path }): Promise<ChangeEntry> => {
    const diff = status === "??" ? await readUntrackedPatch(target, path, execGit) : trackedPatches.get(path) ?? "";
    return {
      path,
      status,
      additions: countDiffLines(diff, "+"),
      deletions: countDiffLines(diff, "-"),
      diff: diff || `No diff output available for ${path}.`
    };
  });
};

const readCommitHistory = async (target: WorkspaceTarget, execGit: WorkspaceGitExec): Promise<CommitHistoryEntry[]> => {
  const format = "%H%x09%h%x09%an%x09%aI%x09%s";
  const { stdout } = await execGit(target, ["log", `--pretty=format:${format}`, "-n", "20"]);

  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [hash = "", shortHash = "", author = "", authoredAt = "", subject = ""] = line.split("\t");
      return {
        hash,
        shortHash,
        author,
        authoredAt,
        subject
      };
    });
};

const readProjectBranches = async (target: WorkspaceTarget, execGit: WorkspaceGitExec): Promise<string[]> => {
  const { stdout } = await execGit(target, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]);

  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
};

const readCommitEntry = async (
  target: WorkspaceTarget,
  hash: string,
  execGit: WorkspaceGitExec
): Promise<CommitHistoryEntry | null> => {
  const format = "%H%x09%h%x09%an%x09%aI%x09%s";
  const { stdout } = await execGit(target, ["log", `--pretty=format:${format}`, "-n", "1", hash]);
  const line = stdout.trim();
  if (!line) {
    return null;
  }

  const [fullHash, shortHash, author, authoredAt, ...subjectParts] = line.split("\t");
  if (!fullHash || !shortHash || !author || !authoredAt || subjectParts.length === 0) {
    return null;
  }

  return {
    hash: fullHash,
    shortHash,
    author,
    authoredAt,
    subject: subjectParts.join("\t")
  };
};

const readCommitChanges = async (
  target: WorkspaceTarget,
  hash: string,
  execGit: WorkspaceGitExec
): Promise<ChangeEntry[]> => {
  const { stdout } = await execGit(target, ["show", "--format=", "--name-status", "--find-renames", hash]);

  const files = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [status, ...pathParts] = line.split("\t");
      return {
        status: mapCommitChangeStatus(status || ""),
        path: pathParts[pathParts.length - 1] || ""
      };
    })
    .filter((entry) => entry.path);

  const changes = await Promise.all(
    files.map(async (file) => {
      const { stdout: diffStdout } = await execGit(target, ["show", "--format=", "--patch", hash, "--", file.path], 1024 * 1024 * 4);
      const diff = diffStdout.trim() || `No patch available for ${file.path}`;

      return {
        path: file.path,
        status: file.status,
        additions: countDiffLines(diff, "+"),
        deletions: countDiffLines(diff, "-"),
        diff
      } satisfies ChangeEntry;
    })
  );

  return changes;
};

export const createWorkspaceGitBindings = (execGit: WorkspaceGitExec) => ({
  getWorkspaceForgeRepo: (target: WorkspaceTarget, options?: { gitlabHost?: string | null }) =>
    getWorkspaceForgeRepo(target, execGit, options),
  commitWorkspaceChanges: (target: WorkspaceTarget, message: string, selectedPaths: string[] | null) =>
    commitWorkspaceChanges(target, message, selectedPaths, execGit),
  pullWorkspaceChanges: (target: WorkspaceTarget) => pullWorkspaceChanges(target, execGit),
  pushWorkspaceChanges: (target: WorkspaceTarget) => pushWorkspaceChanges(target, execGit),
  discardWorkspaceChange: (target: WorkspaceTarget, relativePath: string, gitStatus: string) =>
    discardWorkspaceChange(target, relativePath, gitStatus, execGit),
  readCurrentBranch: (target: WorkspaceTarget) => readCurrentBranch(target, execGit),
  readGitChanges: (target: WorkspaceTarget) => readGitChanges(target, execGit),
  readCommitHistory: (target: WorkspaceTarget) => readCommitHistory(target, execGit),
  readProjectBranches: (target: WorkspaceTarget) => readProjectBranches(target, execGit),
  readCommitEntry: (target: WorkspaceTarget, hash: string) => readCommitEntry(target, hash, execGit),
  readCommitChanges: (target: WorkspaceTarget, hash: string) => readCommitChanges(target, hash, execGit)
});
