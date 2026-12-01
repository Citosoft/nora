import type { ReactNode } from "react";
import type {
  AgentCatalogEntry,
  ForgeProvider,
  ForgeWorkItemDetail,
  ForgeWorkItemKind
} from "@shared/appTypes";
import type { ForgeReviewAgentTargetMode, ForgeReviewCommentSelection } from "@/components/app/types/forgeReviewHandoff.types";
import type { ForgeDetailPanelProps } from "@/components/app/types/panel.types";

export interface ForgeStateBadge {
  label: string;
  variant: "success" | "warning" | "destructive" | "outline";
}

export interface ForgeDiffSummary {
  fileCount: number;
  additions: number;
  deletions: number;
}

export interface ForgeDetailHeaderProps {
  backLabel: string;
  repoLabel: string;
  provider: ForgeProvider;
  webUrl?: string | null;
  loading: boolean;
  disabled?: boolean;
  onBack: () => void;
  onRefresh: () => void;
  onOpenUrl: (url: string) => void;
  actions?: ReactNode;
}

export interface ForgeDetailDocumentHeaderProps {
  detail: ForgeWorkItemDetail;
  provider: ForgeProvider;
  diffSummary?: ForgeDiffSummary | null;
}

export interface ForgeDiscussionProps {
  itemId: string;
  comments: readonly ForgeWorkItemDetail["comments"][number][];
  commentLoading: boolean;
  ariaLabel?: string;
  onCommentSubmit: ForgeDetailPanelProps["onCommentSubmit"];
}

export interface ForgeReviewHandoffPopoverProps {
  selections: readonly ForgeReviewCommentSelection[];
  selectedIds: readonly string[];
  onSelectedIdsChange: (ids: string[]) => void;
  targetMode: ForgeReviewAgentTargetMode;
  onTargetModeChange: (mode: ForgeReviewAgentTargetMode) => void;
  availableTools: readonly AgentCatalogEntry[];
  disabled: boolean;
  onSpawnReviewAgent: ForgeDetailPanelProps["onSpawnReviewAgent"];
}

export type PullRequestDetailPanelProps = Omit<ForgeDetailPanelProps, "detail"> & {
  detail: ForgeWorkItemDetail;
  provider: ForgeProvider;
};

export interface ForgeDetailLoadingShellProps {
  expectedKind?: ForgeWorkItemKind;
  repoFullName?: string | null;
  provider: ForgeProvider;
  loading: boolean;
  errorMessage: string | null;
  onBack: () => void;
  onRefresh: () => void;
}
