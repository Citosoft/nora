import type { ForgeOverview } from "./types/integrations.types";

/** An overview with no repository data, optionally carrying a user-facing failure. */
export function createEmptyForgeOverview(patch: Partial<ForgeOverview> = {}): ForgeOverview {
  return {
    repo: null,
    pullRequests: [],
    issues: [],
    workflowRuns: [],
    gitlabUserMergeRequests: [],
    gitlabUserMergeRequestsErrorMessage: null,
    errorMessage: null,
    reconnectProvider: null,
    ...patch
  };
}
