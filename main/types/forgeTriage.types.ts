import type { ForgeRepoSummary, ForgeWorkItemKind, ForgeWorkItemSummary, ForgeWorkflowRunSummary } from "@shared/appTypes";

export type ForgeAttentionReason = "review-requested" | "changes-requested" | "ci-failed" | "assigned";

/** Open work that is waiting on the signed-in user, rather than general repository activity. */
export interface ForgeAttentionItem {
  kind: ForgeWorkItemKind;
  item: ForgeWorkItemSummary;
  reasons: ForgeAttentionReason[];
}

export interface ForgeTriage {
  repo: ForgeRepoSummary | null;
  attention: ForgeAttentionItem[];
  pullRequests: ForgeWorkItemSummary[];
  issues: ForgeWorkItemSummary[];
  workflowRuns: ForgeWorkflowRunSummary[];
  /** User-facing reason some or all of the repository could not be read. */
  errorMessage: string | null;
}
