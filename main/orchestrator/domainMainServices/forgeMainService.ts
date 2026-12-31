import type {
  ForgeAddCommentPayload,
  ForgeCreateIssuePayload,
  ForgeCreatePullRequestPayload,
  ForgeRequestOptions,
  ForgeWorkItemAction,
  ForgeWorkItemKind
} from "@shared/appTypes";
import type { ForgeHelpers } from "../../types/orchestratorForge.types";
import type { ForgeService } from "../../types/mainServices.types";

export class ForgeMainService implements ForgeService {
  constructor(private readonly helpers: ForgeHelpers) {}

  getForgeTriage: ForgeHelpers["getForgeTriage"] = (projectId, credentials) =>
    this.helpers.getForgeTriage(projectId, credentials);

  verifyGitlabToken: ForgeHelpers["verifyGitlabToken"] = (request) =>
    this.helpers.verifyGitlabToken(request);

  getForgeOverview = (projectId: string, options: ForgeRequestOptions) =>
    this.helpers.getForgeOverview(projectId, options);

  getForgeBranchPullRequestStatus = (projectId: string, branch: string, options: ForgeRequestOptions) =>
    this.helpers.getForgeBranchPullRequestStatus(projectId, branch, options);

  getForgeBranchChanges = (projectId: string, checkoutPath: string, options: ForgeRequestOptions) =>
    this.helpers.getForgeBranchChanges(projectId, checkoutPath, options);

  getForgeBranchDiff = (projectId: string, checkoutPath: string) =>
    this.helpers.getForgeBranchDiff(projectId, checkoutPath);

  getForgeWorkItemDetail = (projectId: string, kind: ForgeWorkItemKind, number: number, options: ForgeRequestOptions) =>
    this.helpers.getForgeWorkItemDetail(projectId, kind, number, options);

  getForgeWorkflowRunDetail = (projectId: string, runId: number, options: ForgeRequestOptions) =>
    this.helpers.getForgeWorkflowRunDetail(projectId, runId, options);

  getForgeWorkflowJobLog = (projectId: string, jobId: string, options: ForgeRequestOptions) =>
    this.helpers.getForgeWorkflowJobLog(projectId, jobId, options);

  addForgeWorkItemComment = (
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    payload: ForgeAddCommentPayload,
    options: ForgeRequestOptions
  ) => this.helpers.addForgeWorkItemComment(projectId, kind, number, payload, options);

  createForgePullRequest = (
    projectId: string,
    payload: ForgeCreatePullRequestPayload,
    options: ForgeRequestOptions
  ) => this.helpers.createForgePullRequest(projectId, payload, options);

  createForgeIssue = (
    projectId: string,
    payload: ForgeCreateIssuePayload,
    options: ForgeRequestOptions
  ) => this.helpers.createForgeIssue(projectId, payload, options);

  performForgeWorkItemAction = (
    projectId: string,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ) => this.helpers.performForgeWorkItemAction(projectId, kind, number, action, options);
}
