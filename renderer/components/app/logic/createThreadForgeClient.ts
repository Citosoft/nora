import { noraIntegrationClient } from "@/components/app/clients/noraIntegrationClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { ThreadForgeClient } from "@/components/app/types/threadForge.types";
import type { ForgeRequestOptions } from "@shared/appTypes";

export function createThreadForgeClient(options: ForgeRequestOptions): ThreadForgeClient {
  return {
    connections: { github: !!options.githubToken?.trim(), gitlab: !!options.gitlabToken?.trim() },
    readIssues: async (projectId) => {
      const overview = await noraIntegrationClient.getForgeOverview(projectId, options);
      if (overview.errorMessage) throw new Error(overview.errorMessage);
      if (!overview.repo) throw new Error("Connect a GitHub or GitLab repository to select issues.");
      return overview.issues;
    },
    readBranchRequest: (projectId, branch) => noraIntegrationClient.getForgeBranchPullRequestStatus(projectId, branch, options),
    readBranchChanges: (projectId, checkoutPath) => noraIntegrationClient.getForgeBranchChanges(projectId, checkoutPath, options),
    readBranchDiff: (projectId, checkoutPath) => noraIntegrationClient.getForgeBranchDiff(projectId, checkoutPath),
    createChangeRequest: async (projectId, payload) => {
      try {
        return await noraIntegrationClient.createForgePullRequest(projectId, payload, options);
      } catch (error: unknown) {
        throw new Error(readIpcErrorMessage(error, "Unable to create pull request."));
      }
    }
  };
}
