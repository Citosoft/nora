import type { ForgeProvider, ForgeWorkItemDetail } from "@shared/appTypes";
import type { ForgeDetailPanelProps } from "../panel.types";

export interface IssueReference { provider: ForgeProvider; number: number; webUrl: string; }
export type IssueDetailPanelProps = Pick<ForgeDetailPanelProps,
  "detailLoading" | "detailErrorMessage" | "actionLoading" | "commentLoading" | "repoFullName" | "repoProvider" |
  "onBackToList" | "onRefreshDetail" | "onOpenUrl" | "onAction" | "onCommentSubmit" | "onStartIssueThread"
> & { detail: ForgeWorkItemDetail; };
export interface IssueReferencePillProps { reference: IssueReference; }
