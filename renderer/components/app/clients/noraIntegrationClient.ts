import type {
  ChangeEntry,
  ForgeAddCommentPayload,
  ForgeBranchChanges,
  ForgeBranchPullRequestStatus,
  ForgeCreateIssuePayload,
  ForgeCreatePullRequestPayload,
  ForgeOAuthProviderConfig,
  ForgeRequestOptions,
  ForgeWorkItemAction,
  ForgeWorkItemKind,
  GitlabTokenVerificationRequest,
  VercelRedeployPayload,
  VercelRuntimeLogStreamRequest
} from "@shared/appTypes";
import type { IntegrationGateway } from "@shared/ipc/types/integrationGateway.types";
import { createNoraClient, NORA_INTEGRATION_CLIENT_METHODS } from "./noraClientFactory";

const baseIntegrationClient = createNoraClient(NORA_INTEGRATION_CLIENT_METHODS);

export const noraIntegrationClient: IntegrationGateway = {
  ...baseIntegrationClient,
  getForgeOAuthProviders: (): Promise<ForgeOAuthProviderConfig[]> => baseIntegrationClient.getForgeOAuthProviders(),
  startForgeOAuth: (provider: "github" | "gitlab" | "vercel") => baseIntegrationClient.startForgeOAuth(provider),
  verifyGitlabToken: (request: GitlabTokenVerificationRequest) => baseIntegrationClient.verifyGitlabToken(request),
  getForgeOverview: (projectId: string, options: ForgeRequestOptions) => baseIntegrationClient.getForgeOverview(projectId, options),
  getForgeBranchPullRequestStatus: (projectId: string, branch: string, options: ForgeRequestOptions): Promise<ForgeBranchPullRequestStatus | null> =>
    baseIntegrationClient.getForgeBranchPullRequestStatus(projectId, branch, options),
  getForgeBranchChanges: (projectId: string, checkoutPath: string, options: ForgeRequestOptions): Promise<ForgeBranchChanges | null> =>
    baseIntegrationClient.getForgeBranchChanges(projectId, checkoutPath, options),
  getForgeBranchDiff: (projectId: string, checkoutPath: string): Promise<ChangeEntry[] | null> =>
    baseIntegrationClient.getForgeBranchDiff(projectId, checkoutPath),
  getForgeWorkItemDetail: (projectId: string, kind: ForgeWorkItemKind, number: number, options: ForgeRequestOptions) =>
    baseIntegrationClient.getForgeWorkItemDetail(projectId, kind, number, options),
  getForgeWorkflowRunDetail: (projectId: string, runId: number, options: ForgeRequestOptions) =>
    baseIntegrationClient.getForgeWorkflowRunDetail(projectId, runId, options),
  getForgeWorkflowJobLog: (projectId: string, jobId: string, options: ForgeRequestOptions) =>
    baseIntegrationClient.getForgeWorkflowJobLog(projectId, jobId, options),
  performForgeWorkItemAction: (
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ) => baseIntegrationClient.performForgeWorkItemAction(projectId, kind, number, action, options),
  addForgeWorkItemComment: (
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    payload: ForgeAddCommentPayload,
    options: ForgeRequestOptions
  ) => baseIntegrationClient.addForgeWorkItemComment(projectId, kind, number, payload, options),
  createForgePullRequest: (projectId: string, payload: ForgeCreatePullRequestPayload, options: ForgeRequestOptions) =>
    baseIntegrationClient.createForgePullRequest(projectId, payload, options),
  createForgeIssue: (projectId: string, payload: ForgeCreateIssuePayload, options: ForgeRequestOptions) =>
    baseIntegrationClient.createForgeIssue(projectId, payload, options),
  listVercelProjects: (token: string) => baseIntegrationClient.listVercelProjects(token),
  listVercelDeployments: (token: string, projectId: string, teamId?: string | null) =>
    baseIntegrationClient.listVercelDeployments(token, projectId, teamId),
  redeployVercelDeployment: (token: string, payload: VercelRedeployPayload) => baseIntegrationClient.redeployVercelDeployment(token, payload),
  startVercelRuntimeLogStream: (request: VercelRuntimeLogStreamRequest) => baseIntegrationClient.startVercelRuntimeLogStream(request),
  stopVercelRuntimeLogStream: () => baseIntegrationClient.stopVercelRuntimeLogStream(),
  onVercelRuntimeLogEvent: (listener) => baseIntegrationClient.onVercelRuntimeLogEvent(listener)
};
