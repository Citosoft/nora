import type {
  ChangeEntry,
  ForgeAddCommentPayload,
  ForgeBranchChanges,
  ForgeBranchPullRequestStatus,
  ForgeCreateIssuePayload,
  ForgeCreatePullRequestPayload,
  ForgeOAuthProviderConfig,
  ForgeOAuthResult,
  ForgeOverview,
  ForgeRequestOptions,
  ForgeWorkItemAction,
  ForgeWorkItemDetail,
  ForgeWorkflowJobLog,
  ForgeWorkflowRunDetail,
  ForgeWorkItemKind,
  GitlabTokenVerificationRequest,
  GitlabTokenVerificationResult,
  OAuthProvider,
  VercelDeploymentSummary,
  VercelProjectSummary,
  VercelRedeployPayload,
  VercelRuntimeLogStreamEvent,
  VercelRuntimeLogStreamRequest
} from "../../appTypes";

export interface IntegrationBridge {
  getForgeOAuthProviders: () => Promise<ForgeOAuthProviderConfig[]>;
  startForgeOAuth: (provider: OAuthProvider) => Promise<ForgeOAuthResult>;
  verifyGitlabToken: (request: GitlabTokenVerificationRequest) => Promise<GitlabTokenVerificationResult>;
  getForgeOverview: (projectId: string, options: ForgeRequestOptions) => Promise<ForgeOverview>;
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
  listVercelProjects: (token: string) => Promise<VercelProjectSummary[]>;
  listVercelDeployments: (
    token: string,
    vercelProjectId: string,
    teamId?: string | null
  ) => Promise<VercelDeploymentSummary[]>;
  redeployVercelDeployment: (token: string, payload: VercelRedeployPayload) => Promise<VercelDeploymentSummary>;
  startVercelRuntimeLogStream: (request: VercelRuntimeLogStreamRequest) => Promise<void>;
  stopVercelRuntimeLogStream: () => Promise<void>;
  onVercelRuntimeLogEvent: (listener: (payload: VercelRuntimeLogStreamEvent) => void) => () => void;
}

export interface IntegrationGateway extends IntegrationBridge {}
