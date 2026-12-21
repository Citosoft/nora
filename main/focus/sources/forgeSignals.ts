import { createHash } from "node:crypto";
import { externalUrlSchema } from "@shared/focus/home";
import type { ExternalCandidate, FocusWorkspace } from "@main/types/focus/home.types";
import type { ForgeSignalsDeps } from "@main/types/focus/sources.types";

const MAX_REPOS = 6;
const MAX_PRS_PER_REPO = 4;
const MAX_ISSUES_PER_REPO = 3;
const MAX_RUNS_PER_REPO = 2;

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = externalUrlSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function collectForgeSignals(
  workspaces: readonly FocusWorkspace[],
  deps: ForgeSignalsDeps
): Promise<ExternalCandidate[]> {
  const repos = workspaces.filter((ws) => ws.kind === "repository").slice(0, MAX_REPOS);
  if (!repos.length) return [];
  const results = await Promise.allSettled(repos.map(async (workspace): Promise<ExternalCandidate[]> => {
    const overview = await deps.getForgeOverview(workspace.id, {});
    const out: ExternalCandidate[] = [];
    const repoName = overview.repo?.fullName ?? workspace.name;

    for (const pr of overview.pullRequests.slice(0, MAX_PRS_PER_REPO)) {
      const key = createHash("sha256").update(`pr:${workspace.id}:${pr.number}:${pr.updatedAt}`).digest("hex");
      out.push({
        key,
        external: {
          category: "pr",
          title: `PR #${pr.number}: ${pr.title}`.slice(0, 180),
          source: `${repoName}${pr.author ? ` · ${pr.author}` : ""}`.slice(0, 120),
          detail: `${pr.draft ? "Draft pull request" : "Open pull request"} (${pr.state})${pr.author ? ` by ${pr.author}` : ""}`.slice(0, 600),
          at: pr.updatedAt,
          url: safeUrl(pr.webUrl),
          workspaceId: workspace.id
        }
      });
    }

    for (const issue of overview.issues.slice(0, MAX_ISSUES_PER_REPO)) {
      const key = createHash("sha256").update(`issue:${workspace.id}:${issue.number}:${issue.updatedAt}`).digest("hex");
      out.push({
        key,
        external: {
          category: "issue",
          title: `Issue #${issue.number}: ${issue.title}`.slice(0, 180),
          source: `${repoName}${issue.author ? ` · ${issue.author}` : ""}`.slice(0, 120),
          detail: `Open issue (${issue.state})${issue.author ? ` by ${issue.author}` : ""}`.slice(0, 600),
          at: issue.updatedAt,
          url: safeUrl(issue.webUrl),
          workspaceId: workspace.id
        }
      });
    }

    const failedRuns = overview.workflowRuns
      .filter((run) => run.conclusion === "failure" || run.conclusion === "timed_out")
      .slice(0, MAX_RUNS_PER_REPO);
    for (const run of failedRuns) {
      const key = createHash("sha256").update(`ci:${workspace.id}:${run.id}:${run.updatedAt}`).digest("hex");
      out.push({
        key,
        external: {
          category: "deploy",
          title: `CI failed: ${run.name}`.slice(0, 180),
          source: `${repoName} · ${run.branch ?? "CI"}`.slice(0, 120),
          detail: `Workflow run "${run.name}" ended with ${run.conclusion ?? run.status}`.slice(0, 600),
          at: run.updatedAt,
          url: safeUrl(run.webUrl),
          workspaceId: workspace.id
        }
      });
    }

    return out;
  }));
  return results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
}
