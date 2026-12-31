import type {
  ChangeEntry,
  ForgeAddCommentPayload,
  ForgeBranchChanges,
  ForgeBranchPullRequestStatus,
  ForgeCreateIssuePayload,
  ForgeCredentials,
  ForgeCreatePullRequestPayload,
  ForgeOverview,
  ForgeRepoSummary,
  ForgeRequestOptions,
  ForgeWorkItemAction,
  ForgeWorkItemKind,
  ForgeWorkItemSummary,
  GitlabTokenVerificationRequest,
  GitlabTokenVerificationResult,
  ProjectSummary
} from "@shared/appTypes";
import { normalizeGitlabHost, resolveGitlabHost } from "@shared/forgeHost";
import { createEmptyForgeOverview } from "@shared/forgeOverview";
import { isGitProject } from "@shared/projectVersionControl";
import { ForgeRequestError } from "./forge-remote/responseError";
import type { ForgeTriage } from "../types/forgeTriage.types";
import type { ForgeHelperDeps, ForgeHelpers } from "../types/orchestratorForge.types";

const NO_REPO_ERROR = "No supported GitHub or GitLab origin remote was found for this workspace.";

function describeTriageFailure(error: unknown, repo: ForgeRepoSummary, tokenWithheld: boolean): string {
  if (tokenWithheld) return `Set your GitLab host to ${repo.host} in Settings → Integrations if your account is on that server.`;
  if (error instanceof ForgeRequestError) return error.message;
  console.warn("Failed to read repository for Home triage", error);
  return "Couldn't load repository activity. Try again later.";
}

export function createForgeHelpers(deps: ForgeHelperDeps): ForgeHelpers {
  async function resolveForgeRepo(
    projectId: string,
    options: ForgeRequestOptions
  ): Promise<ForgeRepoSummary | null> {
    const overrideHost = normalizeGitlabHost(options.forgeRepoHostOverride) ?? null;
    const overrideFullName = options.forgeRepoFullNameOverride?.trim() ?? "";
    if (overrideHost && overrideFullName) {
      const segments = overrideFullName.split("/").filter(Boolean);
      if (segments.length >= 2) {
        return {
          provider: "gitlab",
          host: overrideHost,
          owner: segments[0] ?? "",
          name: segments.slice(1).join("/"),
          fullName: overrideFullName,
          webUrl: `https://${overrideHost}/${overrideFullName}`
        };
      }
    }

    const project = await deps.resolveProjectSummaryById(projectId);
    return readProjectForgeRepo(project, options);
  }

  /** Plain folders have no git remotes, so they never resolve to a forge repository. */
  async function readProjectForgeRepo(
    project: ProjectSummary,
    options: ForgeRequestOptions
  ): Promise<ForgeRepoSummary | null> {
    return isGitProject(project)
      ? deps.getWorkspaceForgeRepo(deps.getProjectTarget(project), { gitlabHost: options.gitlabHost })
      : null;
  }

  function requireRepo(repo: ForgeRepoSummary | null): ForgeRepoSummary {
    if (!repo) {
      throw new Error(NO_REPO_ERROR);
    }
    return repo;
  }

  async function requireForgeRepo(projectId: string, options: ForgeRequestOptions): Promise<ForgeRepoSummary> {
    return requireRepo(await resolveForgeRepo(projectId, options));
  }

  async function getForgeOverview(projectId: string, options: ForgeRequestOptions): Promise<ForgeOverview> {
    const project = await deps.resolveProjectSummaryById(projectId);
    let gitlabUserMergeRequests: ForgeWorkItemSummary[] = [];
    let gitlabUserMergeRequestsErrorMessage: string | null = null;
    try {
      const repo = await readProjectForgeRepo(project, options);
      if (options.gitlabToken?.trim()) {
        const gitlabHost = normalizeGitlabHost(options.gitlabHost) ?? (repo?.provider === "gitlab" ? repo.host : "gitlab.com");
        try {
          gitlabUserMergeRequests = await deps.fetchGitlabUserMergeRequests(gitlabHost, options);
        } catch (error: unknown) {
          gitlabUserMergeRequestsErrorMessage = error instanceof ForgeRequestError ? error.message : "Couldn't load GitLab merge requests.";
        }
      }
      if (!repo) {
        return createEmptyForgeOverview({ gitlabUserMergeRequests, gitlabUserMergeRequestsErrorMessage });
      }

      const overview = await deps.fetchForgeOverviewForRepo(repo, options);
      return {
        ...overview,
        gitlabUserMergeRequests,
        gitlabUserMergeRequestsErrorMessage
      };
    } catch (error: unknown) {
      if (!(error instanceof ForgeRequestError)) {
        console.warn("Failed to load forge overview", error);
      }
      return createEmptyForgeOverview({
        gitlabUserMergeRequests,
        gitlabUserMergeRequestsErrorMessage,
        errorMessage: error instanceof ForgeRequestError ? error.message : "Couldn't load repository activity. Try again later.",
        reconnectProvider: error instanceof ForgeRequestError ? error.provider : null
      });
    }
  }

  /**
   * Triage reads every repository unprompted, and any host containing "gitlab" is treated as GitLab. Only send the
   * saved token to the host it belongs to, so cloning from an unknown server cannot expose it.
   */
  function scopeCredentials(repo: ForgeRepoSummary, credentials: ForgeCredentials): ForgeCredentials {
    const tokenHost = normalizeGitlabHost(credentials.gitlabHost)?.toLowerCase() ?? "gitlab.com";
    return repo.provider === "gitlab" && repo.host !== tokenHost ? { ...credentials, gitlabToken: null } : credentials;
  }

  async function getForgeTriage(projectId: string, credentials: ForgeCredentials): Promise<ForgeTriage> {
    const repo = await readProjectForgeRepo(await deps.resolveProjectSummaryById(projectId), credentials);
    if (!repo) {
      return { repo, attention: [], pullRequests: [], issues: [], workflowRuns: [], errorMessage: null };
    }
    const scoped = scopeCredentials(repo, credentials);
    const [overview, attention] = await Promise.allSettled([
      deps.fetchForgeOverviewForRepo(repo, scoped),
      deps.fetchForgeAttentionForRepo(repo, scoped)
    ]);
    const { pullRequests, issues, workflowRuns } = overview.status === "fulfilled" ? overview.value : createEmptyForgeOverview({});
    const failure = [overview, attention].find((result) => result.status === "rejected");
    return {
      repo,
      attention: attention.status === "fulfilled" ? attention.value : [],
      pullRequests,
      issues,
      workflowRuns,
      errorMessage: failure ? describeTriageFailure(failure.reason, repo, scoped !== credentials && !!credentials.gitlabToken?.trim()) : null
    };
  }

  async function getForgeBranchPullRequestStatus(
    projectId: string,
    branch: string,
    options: ForgeRequestOptions
  ) {
    const normalizedBranch = branch.trim();
    if (!normalizedBranch) {
      return null;
    }

    const project = await deps.resolveProjectSummaryById(projectId);
    if (!isGitProject(project)) {
      return null;
    }
    try {
      const state = deps.getSnapshot();
      const sourcePath = state.project?.id === projectId
        ? deps.getActiveChangesRoot(state)
        : project.rootPath;
      const sourceTarget = { path: sourcePath, location: project.location };
      const hasPublishedBranch = await deps.hasRemoteTrackingBranchForTarget(sourceTarget)
        || await deps.hasRemoteBranchForTarget(sourceTarget, normalizedBranch);
      const repo = await readProjectForgeRepo(project, options);
      if (!repo) {
        return null;
      }
      const status = await deps.fetchForgeBranchPullRequestStatusForRepo(repo, normalizedBranch, options);
      if (!status) {
        if (!hasPublishedBranch) {
          return null;
        }
        return {
          branch: normalizedBranch,
          branchExistsOnRemote: true,
          state: "no_pull_request",
          label: "No pull request",
          pullRequestNumber: null,
          webUrl: null
        } satisfies ForgeBranchPullRequestStatus;
      }

      if (hasPublishedBranch && !status.branchExistsOnRemote) {
        return {
          ...status,
          branchExistsOnRemote: true
        };
      }

      return status;
    } catch {
      return null;
    }
  }

  async function getForgeWorkItemDetail(
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    options: ForgeRequestOptions
  ) {
    const repo = await requireForgeRepo(projectId, options);
    return deps.fetchForgeWorkItemDetail(repo, kind, number, options);
  }

  async function getForgeWorkflowRunDetail(
    projectId: string,
    runId: number,
    options: ForgeRequestOptions
  ) {
    const repo = await requireForgeRepo(projectId, options);
    return deps.fetchForgeWorkflowRunDetailForRepo(repo, runId, options);
  }

  async function getForgeWorkflowJobLog(
    projectId: string,
    jobId: string,
    options: ForgeRequestOptions
  ) {
    const repo = await requireForgeRepo(projectId, options);
    return deps.fetchForgeWorkflowJobLogForRepo(repo, jobId, options);
  }

  async function addForgeWorkItemComment(
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    payload: ForgeAddCommentPayload,
    options: ForgeRequestOptions
  ) {
    const repo = await requireForgeRepo(projectId, options);
    await deps.addForgeWorkItemCommentForRepo(repo, kind, number, payload, options);
    return deps.fetchForgeWorkItemDetail(repo, kind, number, options);
  }

  async function createForgePullRequest(
    projectId: string,
    payload: ForgeCreatePullRequestPayload,
    options: ForgeRequestOptions
  ) {
    const state = deps.getSnapshot();
    const project = await deps.resolveProjectSummaryById(projectId);
    const repo = requireRepo(await readProjectForgeRepo(project, options));

    // Thread checkouts name their own source; other callers push from the active checkout.
    const source = payload.sourcePath
      ? await deps.resolveProjectCheckout(project, payload.sourcePath)
      : { path: state.project?.id === projectId ? deps.getActiveChangesRoot(state) : project.rootPath, location: project.location };
    await deps.pushWorkspaceChanges(source);
    const sourceBranch = payload.sourceBranch.trim() || await deps.readCurrentBranch(source);
    return deps.createForgePullRequestForRepo(repo, sourceBranch, payload, options);
  }

  async function createForgeIssue(
    projectId: string,
    payload: ForgeCreateIssuePayload,
    options: ForgeRequestOptions
  ) {
    const repo = await requireForgeRepo(projectId, options);
    return deps.createForgeIssueForRepo(repo, payload, options);
  }

  async function getForgeBranchChanges(
    projectId: string,
    checkoutPath: string,
    options: ForgeRequestOptions
  ): Promise<ForgeBranchChanges | null> {
    const project = await deps.resolveProjectSummaryById(projectId);
    if (!isGitProject(project)) {
      return null;
    }
    const target = await deps.resolveProjectCheckout(project, checkoutPath);
    const [changes, repo] = await Promise.all([
      deps.readBranchChanges(target),
      readProjectForgeRepo(project, options).catch(() => null)
    ]);
    return changes ? { ...changes, provider: repo?.provider ?? null } : null;
  }

  async function getForgeBranchDiff(projectId: string, checkoutPath: string): Promise<ChangeEntry[] | null> {
    const project = await deps.resolveProjectSummaryById(projectId);
    if (!isGitProject(project)) {
      return null;
    }
    return deps.readBranchDiff(await deps.resolveProjectCheckout(project, checkoutPath));
  }

  async function performForgeWorkItemAction(
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ) {
    const repo = await requireForgeRepo(projectId, options);

    await deps.performForgeWorkItemActionForRepo(repo, kind, number, action, options);
    return deps.fetchForgeWorkItemDetail(repo, kind, number, options);
  }

  async function verifyGitlabToken(request: GitlabTokenVerificationRequest): Promise<GitlabTokenVerificationResult> {
    let host = normalizeGitlabHost(request.gitlabHost);
    if (!host && request.projectId) {
      const repo = await deps.resolveProjectSummaryById(request.projectId)
        .then((project) => readProjectForgeRepo(project, { gitlabHost: request.gitlabHost }))
        .catch(() => null);
      if (repo?.provider === "gitlab") {
        host = repo.host;
      }
    }
    return deps.verifyGitlabToken(resolveGitlabHost(host), request.gitlabToken);
  }

  return {
    getForgeOverview,
    getForgeTriage,
    getForgeBranchPullRequestStatus,
    getForgeBranchChanges,
    getForgeBranchDiff,
    getForgeWorkItemDetail,
    getForgeWorkflowRunDetail,
    getForgeWorkflowJobLog,
    addForgeWorkItemComment,
    createForgePullRequest,
    createForgeIssue,
    performForgeWorkItemAction,
    verifyGitlabToken
  };
}
