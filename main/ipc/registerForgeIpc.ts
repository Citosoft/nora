import { getForgeOAuthProviderConfigs, startForgeOAuth } from "@main/forgeOAuth";
import type { MainServices } from "@main/services/mainServices";
import type {
  ForgeAddCommentPayload,
  ForgeCreateIssuePayload,
  ForgeCreatePullRequestPayload,
  ForgeOAuthDevicePrompt,
  ForgeRequestOptions,
  ForgeWorkItemAction,
  ForgeWorkItemKind,
  GitlabTokenVerificationRequest,
  OAuthProvider
} from "@shared/appTypes";
import { ipcMain } from "electron";

interface RegisterForgeIpcDeps {
  services: MainServices;
  notifyForgeOAuthDevicePrompt: (payload: ForgeOAuthDevicePrompt) => void;
}

export function registerForgeIpc({
  services,
  notifyForgeOAuthDevicePrompt
}: RegisterForgeIpcDeps): void {
  ipcMain.handle("app:get-forge-overview", (_event, projectId: string, options: ForgeRequestOptions) =>
    services.forge.getForgeOverview(projectId, options)
  );
  ipcMain.handle("app:get-forge-branch-pull-request-status", (_event, projectId: string, branch: string, options: ForgeRequestOptions) =>
    services.forge.getForgeBranchPullRequestStatus(projectId, branch, options)
  );
  ipcMain.handle("app:get-forge-branch-changes", (_event, projectId: string, checkoutPath: string, options: ForgeRequestOptions) =>
    services.forge.getForgeBranchChanges(projectId, checkoutPath, options)
  );
  ipcMain.handle("app:get-forge-branch-diff", (_event, projectId: string, checkoutPath: string) =>
    services.forge.getForgeBranchDiff(projectId, checkoutPath)
  );
  ipcMain.handle(
    "app:get-forge-work-item-detail",
    (_event, projectId: string, kind: ForgeWorkItemKind, number: number, options: ForgeRequestOptions) =>
      services.forge.getForgeWorkItemDetail(projectId, kind, number, options)
  );
  ipcMain.handle(
    "app:get-forge-workflow-run-detail",
    (_event, projectId: string, runId: number, options: ForgeRequestOptions) =>
      services.forge.getForgeWorkflowRunDetail(projectId, runId, options)
  );
  ipcMain.handle(
    "app:get-forge-workflow-job-log",
    (_event, projectId: string, jobId: string, options: ForgeRequestOptions) =>
      services.forge.getForgeWorkflowJobLog(projectId, jobId, options)
  );
  ipcMain.handle(
    "app:add-forge-work-item-comment",
    (_event, projectId: string, kind: ForgeWorkItemKind, number: number, payload: ForgeAddCommentPayload, options: ForgeRequestOptions) =>
      services.forge.addForgeWorkItemComment(projectId, kind, number, payload, options)
  );
  ipcMain.handle(
    "app:create-forge-pull-request",
    (_event, projectId: string, payload: ForgeCreatePullRequestPayload, options: ForgeRequestOptions) =>
      services.forge.createForgePullRequest(projectId, payload, options)
  );
  ipcMain.handle(
    "app:create-forge-issue",
    (_event, projectId: string, payload: ForgeCreateIssuePayload, options: ForgeRequestOptions) =>
      services.forge.createForgeIssue(projectId, payload, options)
  );
  ipcMain.handle(
    "app:perform-forge-work-item-action",
    (_event, projectId: string, kind: ForgeWorkItemKind, number: number, action: ForgeWorkItemAction, options: ForgeRequestOptions) =>
      services.forge.performForgeWorkItemAction(projectId, kind, number, action, options)
  );
  ipcMain.handle("app:get-forge-oauth-providers", () => getForgeOAuthProviderConfigs());
  ipcMain.handle("app:start-forge-oauth", (_event, provider: OAuthProvider) =>
    startForgeOAuth(provider, notifyForgeOAuthDevicePrompt)
  );
  ipcMain.handle("app:verify-gitlab-token", (_event, request: GitlabTokenVerificationRequest) =>
    services.forge.verifyGitlabToken(request)
  );
}
