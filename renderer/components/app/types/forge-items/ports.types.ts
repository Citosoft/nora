import type {
  ForgeCreateIssuePayload,
  ForgeOverview,
  ForgeProvider,
  ForgeWorkItemDetail,
  ForgeWorkItemKind,
  ForgeWorkItemSummary
} from "@shared/appTypes";

export interface ForgeItemsPorts {
  projectId: string | null;
  overview: ForgeOverview | null;
  loading: boolean;
  refresh(): void;
  reconnect(provider: ForgeProvider): void;
  readDetail(projectId: string, kind: ForgeWorkItemKind, item: ForgeWorkItemSummary): Promise<ForgeWorkItemDetail>;
  open(projectId: string, kind: ForgeWorkItemKind, item: ForgeWorkItemSummary): void;
  showList(): void;
  openCreatePullRequest(): void;
  openCreateIssue(): void;
  createIssue(projectId: string, payload: ForgeCreateIssuePayload): Promise<ForgeWorkItemDetail>;
  openIntegrations(): void;
}
