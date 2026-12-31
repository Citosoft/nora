export type ForgeProvider = "github" | "gitlab";
export type OAuthProvider = ForgeProvider | "vercel";

export interface ForgeOAuthProviderConfig {
  provider: OAuthProvider;
  label: string;
  host: string;
  clientIdConfigured: boolean;
}

export interface ForgeOAuthResult {
  provider: OAuthProvider;
  accessToken: string;
  accountLabel: string | null;
}

export interface ForgeOAuthDevicePrompt {
  provider: OAuthProvider;
  providerLabel: string;
  userCode: string;
  verificationUri: string;
}

export interface GitlabTokenVerificationRequest {
  gitlabToken: string;
  gitlabHost?: string | null;
  projectId?: string | null;
}

export type GitlabTokenVerificationResult =
  | { status: "valid"; host: string; accountLabel: string | null }
  | { status: "expired"; host: string; message: string }
  | { status: "invalid"; host: string; message: string }
  | { status: "unreachable"; host: string; message: string };

export interface ForgeRepoSummary {
  provider: ForgeProvider;
  host: string;
  owner: string;
  name: string;
  fullName: string;
  webUrl: string;
}

export interface ForgeWorkItemSummary {
  draft?: boolean;
  id: string;
  number: number;
  title: string;
  state: string;
  author: string | null;
  sourceRepository: string | null;
  sourceBranch: string | null;
  targetBranch: string | null;
  updatedAt: string;
  webUrl: string;
}

export type ForgeWorkItemKind = "pull_request" | "issue";

export interface ForgeWorkItemComment {
  id: string;
  author: string | null;
  authorAvatarUrl: string | null;
  body: string;
  createdAt: string;
  threadId?: string | null;
  path: string | null;
  oldLine: number | null;
  newLine: number | null;
}

export interface ForgeWorkflowRunSummary {
  id: string;
  name: string;
  status: string;
  conclusion: string | null;
  branch: string | null;
  event: string | null;
  updatedAt: string;
  webUrl: string;
}

export interface ForgeWorkflowRunStepDetail {
  id: string;
  name: string;
  number: number;
  status: string;
  conclusion: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface ForgeWorkflowRunJobDetail {
  id: string;
  name: string;
  status: string;
  conclusion: string | null;
  startedAt: string | null;
  completedAt: string | null;
  webUrl: string | null;
  steps: ForgeWorkflowRunStepDetail[];
}

export interface ForgeWorkflowRunDetail {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  branch: string | null;
  event: string | null;
  createdAt: string;
  updatedAt: string;
  webUrl: string;
  jobs: ForgeWorkflowRunJobDetail[];
}

/** How a log line should be presented; provider markers (e.g. GitHub `##[error]`) are stripped from `text`. */
export type ForgeWorkflowLogLineKind = "output" | "command" | "group" | "error" | "warning" | "notice" | "debug";

export interface ForgeWorkflowLogLine {
  /** Line text with provider markers and timestamps removed; ANSI colour codes are kept for the renderer. */
  text: string;
  kind: ForgeWorkflowLogLineKind;
}

/** One step's slice of a job log: a GitHub Actions step, or a GitLab job log section. */
export interface ForgeWorkflowLogSection {
  id: string;
  name: string;
  /** GitHub step number this section belongs to; null for GitLab sections and unmatched output. */
  stepNumber: number | null;
  durationMs: number | null;
  /** The section has started but not finished (GitLab sections without an end marker). */
  open: boolean;
  hasErrors: boolean;
  lines: ForgeWorkflowLogLine[];
  /** Lines dropped from the start of the section to keep transport and rendering bounded. */
  omittedLineCount: number;
}

export type ForgeWorkflowJobLog =
  | { state: "ready"; jobId: string; sections: ForgeWorkflowLogSection[] }
  | { state: "unavailable"; jobId: string; message: string };

export interface ForgeWorkItemDetail {
  kind: ForgeWorkItemKind;
  item: ForgeWorkItemSummary;
  body: string;
  labels: string[];
  changes: ForgeWorkItemFileChange[];
  comments: ForgeWorkItemComment[];
  capabilities: ForgeWorkItemDetailCapabilities;
  canMerge: boolean;
  canClose: boolean;
  canReopen: boolean;
}

export interface ForgeWorkItemDetailCapabilities {
  supportsInlineComments: boolean;
}

export interface ForgeWorkItemFileChange {
  id: string;
  path: string;
  previousPath: string | null;
  additions: number;
  deletions: number;
  diff: string;
}

export interface ForgeInlineCommentTarget {
  path: string;
  oldLine?: number | null;
  newLine?: number | null;
}

export interface ForgeAddCommentPayload {
  body: string;
  inlineTarget?: ForgeInlineCommentTarget | null;
}

export interface ForgeOverview {
  repo: ForgeRepoSummary | null;
  pullRequests: ForgeWorkItemSummary[];
  issues: ForgeWorkItemSummary[];
  workflowRuns: ForgeWorkflowRunSummary[];
  gitlabUserMergeRequests: ForgeWorkItemSummary[];
  gitlabUserMergeRequestsErrorMessage: string | null;
  /** User-facing summary of why loading failed; never a raw provider payload. */
  errorMessage: string | null;
  /** Provider whose account the user can reconnect to recover from `errorMessage`, when known. */
  reconnectProvider: ForgeProvider | null;
}

export type GithubBranchPullRequestState = "no_pull_request" | "draft" | "open" | "closed" | "merged";

export interface ForgeBranchPullRequestStatus {
  branch: string;
  branchExistsOnRemote: boolean;
  state: GithubBranchPullRequestState;
  label: "No pull request" | "Draft" | "Open" | "Closed" | "Merged";
  pullRequestNumber: number | null;
  webUrl: string | null;
}

/** What a change request from one checkout would contain: its branch diff against the repository's default branch. */
export interface ForgeBranchChanges {
  branch: string;
  /** Default branch the diff is measured against; null when the repository has none to compare with. */
  baseBranch: string | null;
  /** Supported remote the change request would be opened on; null when the checkout has none. */
  provider: ForgeProvider | null;
  files: number;
  additions: number;
  deletions: number;
  /** Line totals omit some untracked files when a checkout has too many to count. */
  partial: boolean;
  /** Commits on the branch that the base branch lacks; a change request needs at least one. */
  commitsAhead: number;
  /** Changed files a change request would not include until they are committed. */
  uncommittedFiles: number;
  /** Local branches a change request could target. */
  branches: string[];
}

export interface ForgeRequestOptions {
  githubToken?: string | null;
  gitlabToken?: string | null;
  gitlabHost?: string | null;
  forgeRepoHostOverride?: string | null;
  forgeRepoFullNameOverride?: string | null;
}

/** Saved account access, without any per-request repository override. */
export type ForgeCredentials = Pick<ForgeRequestOptions, "githubToken" | "gitlabToken" | "gitlabHost">;

export type ForgeWorkItemAction = "merge" | "close" | "reopen";

export interface ForgeCreatePullRequestPayload {
  sourceBranch: string;
  title: string;
  body: string;
  baseBranch: string;
  draft?: boolean;
  /** Checkout to push from; must be the project's root or one of its Git worktrees. Defaults to the active checkout. */
  sourcePath?: string;
}

export interface ForgeCreateIssuePayload {
  title: string;
  body: string;
  labels?: string[];
}

export interface VercelProjectLink {
  type: string | null;
  org: string | null;
  repo: string | null;
  repoUrl: string | null;
  productionBranch: string | null;
}

export interface VercelProjectSummary {
  id: string;
  name: string;
  accountId: string | null;
  teamId: string | null;
  accountSlug: string | null;
  accountName: string | null;
  framework: string | null;
  rootDirectory: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  webUrl: string | null;
  link: VercelProjectLink | null;
}

export interface VercelDeploymentSummary {
  id: string;
  projectId: string;
  projectName: string;
  teamId: string | null;
  url: string | null;
  inspectorUrl: string | null;
  createdAt: string;
  state: string;
  readyState: string | null;
  target: string | null;
  branch: string | null;
  commitSha: string | null;
  creator: string | null;
}

export interface VercelRedeployPayload {
  deploymentId: string;
  vercelProjectId: string;
  teamId?: string | null;
  target?: string | null;
}

export interface VercelRuntimeLogEntry {
  level: string;
  message: string;
  rowId: string;
  source: string;
  timestampInMs: number;
  deploymentId: string | null;
  domain: string | null;
  messageTruncated: boolean;
  requestMethod: string | null;
  requestPath: string | null;
  responseStatusCode: number | null;
}

export interface VercelRuntimeLogStreamRequest {
  token: string;
  vercelProjectId: string;
  deploymentId: string;
  teamId?: string | null;
}

export type VercelRuntimeLogStreamEvent =
  | {
      type: "connected";
      deploymentId: string;
    }
  | {
      type: "entry";
      deploymentId: string;
      entry: VercelRuntimeLogEntry;
    }
  | {
      type: "error";
      deploymentId: string;
      message: string;
    }
  | {
      type: "ended";
      deploymentId: string;
    };
