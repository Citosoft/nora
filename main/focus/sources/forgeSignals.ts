import { createHash } from "node:crypto";
import { externalUrlSchema, UNREAD_REPOSITORY_LIMIT } from "@shared/focus/home";
import type { ForgeCredentials, ForgeWorkItemKind, ForgeWorkItemSummary } from "@shared/types/integrations.types";
import type { ExternalCandidate, FocusWorkspace } from "@main/types/focus/home.types";
import type { ForgeAttentionItem, ForgeAttentionReason, ForgeTriage } from "@main/types/forgeTriage.types";
import type { ForgeSignals, ForgeSignalsDeps, RepositorySignals } from "@main/types/focus/sources.types";
import { withTimeout } from "./withTimeout";

const MAX_REPOS = UNREAD_REPOSITORY_LIMIT;
const MAX_RUNS_PER_REPO = 2;
/** Minimum activity shown per repository; items waiting on the user count towards it and are never cut by it. */
const ACTIVITY_LIMIT: Record<ForgeWorkItemKind, number> = { pull_request: 4, issue: 3 };
const UNREADABLE = "Repository activity couldn’t be loaded. Try again later.";

const REASON_TEXT: Record<ForgeAttentionReason, string> = {
  "review-requested": "The user’s review is requested.",
  "changes-requested": "A reviewer requested changes on the user’s own pull request.",
  "ci-failed": "CI is failing on the user’s own pull request.",
  assigned: "This issue is assigned to the user."
};

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = externalUrlSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const hashKey = (...parts: Array<string | number>) => createHash("sha256").update(parts.join(":")).digest("hex");

function workItemCandidate(
  workspace: FocusWorkspace,
  repoName: string,
  kind: ForgeWorkItemKind,
  item: ForgeWorkItemSummary,
  reasons: readonly ForgeAttentionReason[]
): ExternalCandidate {
  const category = kind === "issue" ? "issue" : "pr";
  const label = kind === "issue" ? "Open issue" : item.draft ? "Draft pull request" : "Open pull request";
  return {
    // Reasons are part of the key because failing checks do not change a pull request's updated time.
    key: hashKey(category, workspace.id, item.number, item.updatedAt, ...reasons),
    external: {
      category,
      title: `${kind === "issue" ? "Issue" : "PR"} #${item.number}: ${item.title}`.slice(0, 180),
      source: `${repoName}${item.author ? ` · ${item.author}` : ""}`.slice(0, 120),
      detail: [...reasons.map((reason) => REASON_TEXT[reason]), `${label} (${item.state})${item.author ? ` by ${item.author}` : ""}`].join(" ").slice(0, 600),
      at: item.updatedAt,
      url: safeUrl(item.webUrl),
      workspaceId: workspace.id
    }
  };
}

function activityCandidates(
  workspace: FocusWorkspace,
  repoName: string,
  kind: ForgeWorkItemKind,
  items: readonly ForgeWorkItemSummary[],
  attention: readonly ForgeAttentionItem[]
): ExternalCandidate[] {
  const listed = new Set(attention.filter((entry) => entry.kind === kind).map((entry) => entry.item.number));
  return items
    .filter((item) => !listed.has(item.number))
    .slice(0, Math.max(0, ACTIVITY_LIMIT[kind] - listed.size))
    .map((item) => workItemCandidate(workspace, repoName, kind, item, []));
}

function repositorySignals(workspace: FocusWorkspace, triage: ForgeTriage): RepositorySignals {
  const repoName = triage.repo?.fullName ?? workspace.name;
  const { attention } = triage;
  const ownFailingBranches = new Set(attention.filter(({ reasons }) => reasons.includes("ci-failed")).map(({ item }) => item.sourceBranch));
  const failedRuns = triage.workflowRuns
    // GitLab reports the outcome in `status` and leaves `conclusion` empty.
    .filter((run) => run.conclusion === "failure" || run.conclusion === "timed_out" || (!run.conclusion && run.status === "failed"))
    .filter((run) => !run.branch || !ownFailingBranches.has(run.branch))
    .slice(0, MAX_RUNS_PER_REPO);
  return {
    attention: attention.map(({ kind, item, reasons }) => workItemCandidate(workspace, repoName, kind, item, reasons)),
    activity: [
      ...activityCandidates(workspace, repoName, "pull_request", triage.pullRequests, attention),
      ...activityCandidates(workspace, repoName, "issue", triage.issues, attention),
      ...failedRuns.map((run): ExternalCandidate => ({
        key: hashKey("ci", workspace.id, run.id, run.updatedAt),
        external: {
          category: "deploy",
          title: `CI failed: ${run.name}`.slice(0, 180),
          source: `${repoName} · ${run.branch ?? "CI"}`.slice(0, 120),
          detail: `Workflow run "${run.name}" ended with ${run.conclusion ?? run.status}`.slice(0, 600),
          at: run.updatedAt,
          url: safeUrl(run.webUrl),
          workspaceId: workspace.id
        }
      }))
    ],
    unread: triage.errorMessage ? { name: repoName.slice(0, 120), reason: triage.errorMessage.slice(0, 240) } : null
  };
}

export async function collectForgeSignals(
  workspaces: readonly FocusWorkspace[],
  deps: ForgeSignalsDeps,
  credentials: ForgeCredentials
): Promise<ForgeSignals> {
  const repos = workspaces.filter((workspace) => workspace.kind === "repository").slice(0, MAX_REPOS);
  const results = await Promise.all(repos.map((workspace) => withTimeout<RepositorySignals>(
    deps.getForgeTriage(workspace.id, credentials).then((triage) => repositorySignals(workspace, triage)),
    { attention: [], activity: [], unread: { name: workspace.name.slice(0, 120), reason: UNREADABLE } },
    deps.timeoutMs
  )));
  return {
    // Triage reviews a limited batch in order, so work waiting on the user comes first across every repository.
    candidates: [...results.flatMap((result) => result.attention), ...results.flatMap((result) => result.activity)],
    unread: results.flatMap((result) => result.unread ?? [])
  };
}
