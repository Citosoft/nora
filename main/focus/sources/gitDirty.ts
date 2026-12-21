import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { ExternalCandidate, FocusWorkspace } from "@main/types/focus/home.types";
import type { GitDirtyDeps } from "@main/types/focus/sources.types";

const execFileAsync = promisify(execFile);
const IDLE_THRESHOLD_MS = 24 * 60 * 60 * 1000;
const MAX_REPOS = 8;

async function defaultGitStatus(cwd: string): Promise<string> {
  const { stdout } = await execFileAsync("git", ["status", "--porcelain"], { cwd, timeout: 2000, maxBuffer: 256 * 1024 });
  return stdout;
}

async function latestChangedMtime(cwd: string, files: readonly string[]): Promise<number | null> {
  let latest: number | null = null;
  for (const relative of files.slice(0, 6)) {
    try {
      const info = await stat(path.join(cwd, relative));
      if (latest === null || info.mtimeMs > latest) latest = info.mtimeMs;
    } catch {
      // Deleted or inaccessible file; skip mtime check for this entry.
    }
  }
  return latest;
}

export async function collectGitDirtySignals(
  workspaces: readonly FocusWorkspace[],
  deps: GitDirtyDeps = {}
): Promise<ExternalCandidate[]> {
  const runStatus = deps.status ?? defaultGitStatus;
  const now = (deps.now ?? Date.now)();
  const repos = workspaces.filter((ws): ws is FocusWorkspace & { path: string } => ws.kind === "repository" && Boolean(ws.path)).slice(0, MAX_REPOS);
  const results = await Promise.allSettled(repos.map(async (workspace): Promise<ExternalCandidate | null> => {
    const raw = await runStatus(workspace.path);
    const lines = raw.split(/\r?\n/).map((line) => line.trimEnd()).filter(Boolean);
    if (!lines.length) return null;
    const files = lines.map((line) => line.slice(3).split(" -> ").pop() ?? "").filter(Boolean);
    const mtime = await latestChangedMtime(workspace.path, files);
    const idleMs = mtime !== null ? now - mtime : 0;
    if (lines.length < 3 && idleMs < IDLE_THRESHOLD_MS) return null;
    const at = new Date(mtime ?? now).toISOString();
    const preview = files.slice(0, 4).join(", ");
    const idleNote = idleMs >= IDLE_THRESHOLD_MS ? ` (last edited ${Math.floor(idleMs / IDLE_THRESHOLD_MS)}d ago)` : "";
    const detail = `${lines.length} uncommitted ${lines.length === 1 ? "file" : "files"}${idleNote}${preview ? `: ${preview}` : ""}`;
    const key = createHash("sha256").update(`git:${workspace.id}:${lines.length}:${preview}`).digest("hex");
    return {
      key,
      external: {
        category: "git",
        title: `Uncommitted changes in ${workspace.name}`,
        source: `Git · ${workspace.name}`,
        detail: detail.slice(0, 600),
        at,
        url: null,
        workspaceId: workspace.id
      }
    };
  }));
  return results.flatMap((result) => result.status === "fulfilled" && result.value ? [result.value] : []);
}
