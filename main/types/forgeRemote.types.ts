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
import type { ForgeAttentionItem } from "./forgeTriage.types";

export type CountDiffLinesFn = (diff: string, prefix: string) => number;

export interface NormalizedInlineCommentTarget {
  path: string;
  oldLine: number | null;
  newLine: number | null;
  hasOldLine: boolean;
  hasNewLine: boolean;
}

export interface ForgeProviderRemoteAdapter {
  fetchOverviewForRepo: (repo: ForgeRepoSummary, options: ForgeRequestOptions) => Promise<ForgeOverview>;
  /** Open work waiting on the signed-in user; empty when the request is signed out. */
  fetchAttentionForRepo: (repo: ForgeRepoSummary, options: ForgeRequestOptions) => Promise<ForgeAttentionItem[]>;
  fetchUserMergeRequests: (host: string, options: ForgeRequestOptions) => Promise<ForgeWorkItemSummary[]>;
  fetchBranchPullRequestStatusForRepo: (
    repo: ForgeRepoSummary,
    branch: string,
    options: ForgeRequestOptions
  ) => Promise<ForgeBranchPullRequestStatus | null>;
  fetchWorkItemDetail: (
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  fetchWorkflowRunDetailForRepo: (
    repo: ForgeRepoSummary,
    runId: number,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkflowRunDetail>;
  fetchWorkflowJobLogForRepo: (
    repo: ForgeRepoSummary,
    jobId: string,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkflowJobLog>;
  performWorkItemActionForRepo: (
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    action: ForgeWorkItemAction,
    options: ForgeRequestOptions
  ) => Promise<void>;
  addWorkItemCommentForRepo: (
    repo: ForgeRepoSummary,
    kind: ForgeWorkItemKind,
    number: number,
    payload: ForgeAddCommentPayload,
    options: ForgeRequestOptions
  ) => Promise<void>;
  createPullRequestForRepo: (
    repo: ForgeRepoSummary,
    sourceBranch: string,
    payload: ForgeCreatePullRequestPayload,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
  createIssueForRepo: (
    repo: ForgeRepoSummary,
    payload: ForgeCreateIssuePayload,
    options: ForgeRequestOptions
  ) => Promise<ForgeWorkItemDetail>;
}
