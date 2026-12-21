import type { LoopRun } from "@shared/appTypes";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";
import type { WorkingNowOwner, WorkingNowRow } from "@/components/app/types/work-home/workHome.types";

export const WORKING_NOW_LIMIT = 6;
const ACTIVE_RUN_STATUSES: ReadonlySet<LoopRun["status"]> = new Set(["preparing", "running", "pausing"]);

export function isRunInProgress(run: Pick<LoopRun, "status">): boolean {
  return ACTIVE_RUN_STATUSES.has(run.status);
}

function threadOwner(row: ThreadNavigationRow): WorkingNowOwner {
  return row.bot ? { kind: "bot", bot: { id: row.bot.botId, name: row.bot.name, avatar: row.bot.avatar } } : { kind: "nora" };
}

/**
 * Work in flight, newest first: threads running or queued (already split out by the home's activity, so none is also waiting on the user)
 * and workflow runs that have not paused or finished. Paused runs reach Home through the Inbox instead.
 */
export function buildWorkingNow(threads: readonly ThreadNavigationRow[], runs: readonly LoopRun[]): WorkingNowRow[] {
  const fromThreads = threads.map<WorkingNowRow>((row) => ({ id: `thread:${row.id}`, title: row.title, owner: threadOwner(row), startedAt: row.updatedAt, open: { kind: "thread", row } }));
  const fromRuns = runs.filter(isRunInProgress).map<WorkingNowRow>((run) => ({
    id: `run:${run.id}`, title: run.definition.name, owner: { kind: "nora" }, startedAt: run.startedAt ?? run.createdAt,
    open: { kind: "inbox", target: { kind: "workflow", projectId: run.projectId, runId: run.id } }
  }));
  return [...fromThreads, ...fromRuns].sort((a, b) => b.startedAt.localeCompare(a.startedAt) || a.id.localeCompare(b.id)).slice(0, WORKING_NOW_LIMIT);
}
