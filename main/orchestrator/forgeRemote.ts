import type {
  ForgeAddCommentPayload,
  ForgeBranchPullRequestStatus,
  ForgeCreateIssuePayload,
  ForgeCreatePullRequestPayload,
  ForgeOverview,
  ForgeRepoSummary,
  ForgeRequestOptions,
  ForgeWorkItemAction,
  ForgeWorkItemDetail,
  ForgeWorkItemKind,
  ForgeWorkItemSummary,
  ForgeWorkflowJobLog,
  ForgeWorkflowRunDetail
} from "@shared/appTypes";
import type { CountDiffLinesFn, ForgeProviderRemoteAdapter } from "../types/forgeRemote.types";
import type { ForgeAttentionItem } from "../types/forgeTriage.types";
import { createGithubForgeRemoteAdapter } from "./forge-remote/githubAdapter";
import { createGitlabForgeRemoteAdapter } from "./forge-remote/gitlabAdapter";
import { verifyGitlabPersonalAccessToken } from "./forge-remote/gitlabTokenVerification";

export function createForgeRemoteOps(countDiffLines: CountDiffLinesFn) {
  const providerAdapters: Record<ForgeRepoSummary["provider"], ForgeProviderRemoteAdapter> = {
    github: createGithubForgeRemoteAdapter(countDiffLines),
    gitlab: createGitlabForgeRemoteAdapter(countDiffLines)
  };

  function getAdapterForRepo(repo: ForgeRepoSummary): ForgeProviderRemoteAdapter {
    return providerAdapters[repo.provider];
  }

  async function fetchForgeOverviewForRepo(
    repo: ForgeRepoSummary,
    options: ForgeRequestOptions
  ): Promise<ForgeOverview> {
    return getAdapterForRepo(repo).fetchOverviewForRepo(repo, options);
  }

  async function fetchForgeAttentionForRepo(repo: ForgeRepoSummary, options: ForgeRequestOptions): Promise<ForgeAttentionItem[]> {
    return getAdapterForRepo(repo).fetchAttentionForRepo(repo, options);
  }

  async function fetchGitlabUserMergeRequests(
    host: string,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemSummary[]> {
    return providerAdapters.gitlab.fetchUserMergeRequests(host, options);
  }

  async function fetchForgeBranchPullRequestStatusForRepo(
    repo: ForgeRepoSummary,
    branch: string,
    options: ForgeRequestOptions
  ): Promise<ForgeBranchPullRequestStatus | null> {
    return getAdapterForRepo(repo).fetchBranchPullRequestStatusForRepo(repo, branch, options);
  }

  async function fetchForgeWorkItemDetail(
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    return getAdapterForRepo(repo).fetchWorkItemDetail(repo, kind, number, options);
  }

  async function fetchForgeWorkflowRunDetailForRepo(
    repo: ForgeRepoSummary,
    runId: number,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkflowRunDetail> {
    return getAdapterForRepo(repo).fetchWorkflowRunDetailForRepo(repo, runId, options);
  }

  async function fetchForgeWorkflowJobLogForRepo(
    repo: ForgeRepoSummary,
    jobId: string,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkflowJobLog> {
    return getAdapterForRepo(repo).fetchWorkflowJobLogForRepo(repo, jobId, options);
  }

  async function performForgeWorkItemActionForRepo(
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ): Promise<void> {
    await getAdapterForRepo(repo).performWorkItemActionForRepo(repo, kind, number, action, options);
  }

  async function addForgeWorkItemCommentForRepo(
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    payload: ForgeAddCommentPayload,
    options: ForgeRequestOptions
  ): Promise<void> {
    await getAdapterForRepo(repo).addWorkItemCommentForRepo(repo, kind, number, payload, options);
  }

  async function createForgePullRequestForRepo(
    repo: ForgeRepoSummary,
    sourceBranch: string,
    payload: ForgeCreatePullRequestPayload,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    return getAdapterForRepo(repo).createPullRequestForRepo(repo, sourceBranch, payload, options);
  }

  async function createForgeIssueForRepo(
    repo: ForgeRepoSummary,
    payload: ForgeCreateIssuePayload,
    options: ForgeRequestOptions
  ): Promise<ForgeWorkItemDetail> {
    return getAdapterForRepo(repo).createIssueForRepo(repo, payload, options);
  }

  async function verifyGitlabToken(host: string, token: string) {
    return verifyGitlabPersonalAccessToken(host, token);
  }

  return {
    fetchForgeOverviewForRepo,
    fetchForgeAttentionForRepo,
    fetchGitlabUserMergeRequests,
    fetchForgeBranchPullRequestStatusForRepo,
    fetchForgeWorkItemDetail,
    fetchForgeWorkflowRunDetailForRepo,
    fetchForgeWorkflowJobLogForRepo,
    performForgeWorkItemActionForRepo,
    addForgeWorkItemCommentForRepo,
    createForgePullRequestForRepo,
    createForgeIssueForRepo,
    verifyGitlabToken
  };
}
