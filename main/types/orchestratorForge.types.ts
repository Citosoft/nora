import type {
  AppState,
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
  ForgeWorkItemDetail,
  ForgeWorkflowJobLog,
  ForgeWorkflowRunDetail,
  ForgeWorkItemKind,
  ForgeWorkItemSummary,
  GitlabTokenVerificationRequest,
  GitlabTokenVerificationResult,
  ProjectSummary
} from "@shared/appTypes";
import type { ForgeAttentionItem, ForgeTriage } from "./forgeTriage.types";
import type { WorkspaceTarget } from "./internal.types";
import type { GitBranchChanges } from "./gitBranchChanges.types";

export interface ForgeHelperDeps {
  resolveProjectSummaryById: (projectId: string) => Promise<ProjectSummary>;
  getProjectTarget: (project: ProjectSummary) => WorkspaceTarget;
  getWorkspaceForgeRepo: (
    target: WorkspaceTarget,
    options?: { gitlabHost?: string | null }
  ) => Promise<ForgeRepoSummary | null>;
  fetchForgeOverviewForRepo: (repo: ForgeRepoSummary, options: ForgeRequestOptions) => Promise<ForgeOverview>;
  fetchForgeAttentionForRepo: (repo: ForgeRepoSummary, options: ForgeRequestOptions) => Promise<ForgeAttentionItem[]>;
  fetchGitlabUserMergeRequests: (
    host: string,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemSummary[]>;
  fetchForgeBranchPullRequestStatusForRepo: (
    repo: ForgeRepoSummary,
    branch: string,
    options: ForgeRequestOptions
  ) => Promise<ForgeBranchPullRequestStatus | null>;
  fetchForgeWorkItemDetail: (
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  fetchForgeWorkflowRunDetailForRepo: (
    repo: ForgeRepoSummary,
    runId: number,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkflowRunDetail>;
  fetchForgeWorkflowJobLogForRepo: (
    repo: ForgeRepoSummary,
    jobId: string,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkflowJobLog>;
  addForgeWorkItemCommentForRepo: (
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    payload: ForgeAddCommentPayload,
    options: ForgeRequestOptions
  ) => Promise<void>;
  createForgePullRequestForRepo: (
    repo: ForgeRepoSummary,
    sourceBranch: string,
    payload: ForgeCreatePullRequestPayload,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  createForgeIssueForRepo: (
    repo: ForgeRepoSummary,
    payload: ForgeCreateIssuePayload,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  performForgeWorkItemActionForRepo: (
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ) => Promise<void>;
  verifyGitlabToken: (host: string, token: string) => Promise<GitlabTokenVerificationResult>;
  getSnapshot: () => AppState;
  getActiveChangesRoot: (state: AppState) => string;
  hasRemoteTrackingBranchForTarget: (target: WorkspaceTarget) => Promise<boolean>;
  hasRemoteBranchForTarget: (target: WorkspaceTarget, branch: string) => Promise<boolean>;
  pushWorkspaceChanges: (target: WorkspaceTarget) => Promise<void>;
  readCurrentBranch: (target: WorkspaceTarget) => Promise<string>;
  /** Resolves a checkout path to the project root or one of its worktrees, rejecting anything else. */
  resolveProjectCheckout: (project: ProjectSummary, checkoutPath: string) => Promise<WorkspaceTarget>;
  readBranchChanges: (target: WorkspaceTarget) => Promise<GitBranchChanges | null>;
  readBranchDiff: (target: WorkspaceTarget) => Promise<ChangeEntry[] | null>;
}

export interface ForgeHelpers {
  getForgeOverview: (projectId: string, options: ForgeRequestOptions) => Promise<ForgeOverview>;
  getForgeTriage: (projectId: string, credentials: ForgeCredentials) => Promise<ForgeTriage>;
  getForgeBranchPullRequestStatus: (
    projectId: string,
    branch: string,
    options: ForgeRequestOptions
  ) => Promise<ForgeBranchPullRequestStatus | null>;
  getForgeBranchChanges: (
    projectId: string,
    checkoutPath: string,
    options: ForgeRequestOptions
  ) => Promise<ForgeBranchChanges | null>;
  getForgeBranchDiff: (projectId: string, checkoutPath: string) => Promise<ChangeEntry[] | null>;
  getForgeWorkItemDetail: (
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  getForgeWorkflowRunDetail: (
    projectId: string,
    runId: number,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkflowRunDetail>;
  getForgeWorkflowJobLog: (
    projectId: string,
    jobId: string,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkflowJobLog>;
  addForgeWorkItemComment: (
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    payload: ForgeAddCommentPayload,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  createForgePullRequest: (
    projectId: string,
    payload: ForgeCreatePullRequestPayload,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  createForgeIssue: (
    projectId: string,
    payload: ForgeCreateIssuePayload,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  performForgeWorkItemAction: (
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  verifyGitlabToken: (request: GitlabTokenVerificationRequest) => Promise<GitlabTokenVerificationResult>;
}
