import type { ReactNode } from "react";
import type { ConversationHeader } from "@shared/types/conversation/queries.types";
import type { TimelineItem, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { ThreadConnectorsState } from "./threadConnectors.types";
import type { ThreadSubagentSummary } from "./threadSubagents.types";
import type { ThreadSkillsState } from "./threadSkills.types";
import type { ThreadBranchInsights, ThreadForgeClient } from "./threadForge.types";
import type { ThreadOutput, ThreadOutputTarget } from "./threadOutputs.types";
import type { ThreadWebSource } from "./threadWebSources.types";
import type { MessagePins } from "./messagePins.types";

export type ThreadChangeSummary =
  | { status: "pending" | "unavailable" }
  | { status: "ready"; scope: "turn" | "workspace"; files: number; additions: number | null; deletions: number | null; reviews: number; partial: boolean; };
export interface ThreadInsightsInput {
  header: ConversationHeader | undefined;
  items: readonly TimelineItem[];
  workspace: NativeWorkspace;
  hasOlderHistory: boolean;
  forge: ThreadForgeClient | null;
  visible?: boolean;
}
export interface ThreadInsightsPanelProps {
  header: ConversationHeader;
  providerLabel: string;
  connectors: ThreadConnectorsState | null;
  skills: ThreadSkillsState | null;
  changes: ThreadChangeSummary;
  subagents: ThreadSubagentSummary;
  outputs: readonly ThreadOutput[];
  webSources: readonly ThreadWebSource[];
  branch: ThreadBranchInsights;
  pins: MessagePins;
  expanded: boolean;
  /** True when the conversation container is narrower than the docked panel breakpoint. */
  compact?: boolean;
  busy: boolean;
  canSettle: boolean;
  hasOlderHistory: boolean;
  onToggle(): void;
  onLoadHistory(): void;
  onOpenOutput(output: ThreadOutputTarget): Promise<void>;
  onSettleChange(): void;
  /** Switches workspace access when the thread can change mode; omit for a static badge. */
  accessToggle?: { disabled: boolean; onToggle(): void };
}

export interface ThreadInsightsVisibilityState {
  /** Whether the user wants the floating panel open when space allows; false preserves manual dismissal. */
  preferredOpen: boolean;
  /** Whether the conversation container is currently below the auto-hide breakpoint. */
  compact: boolean;
  /** Temporary on-demand open state while the container is compact. */
  openWhileCompact: boolean;
}

export interface ThreadInsightsVisibility {
  expanded: boolean;
  compact: boolean;
  toggle(): void;
}

export interface ThreadBranchSectionProps {
  branch: ThreadBranchInsights;
}

export interface ThreadIdePickerProps {
  workspace: WorkspaceRef;
}

export interface ThreadRunSectionProps {
  workspace: WorkspaceRef;
}

/** Hideable blocks of the floating thread details panel; the header and settle footer always show. */
export type ThreadInsightsSectionId = "overview" | "pinned" | "ide" | "run" | "subagents" | "changes" | "outputs" | "web-sources" | "branch" | "connectors" | "nora-connectors" | "skills";
export interface ThreadInsightsSectionDefinition {
  id: ThreadInsightsSectionId;
  label: string;
}
export interface ThreadInsightsSectionVisibility {
  hidden: ReadonlySet<ThreadInsightsSectionId>;
  isVisible(id: ThreadInsightsSectionId): boolean;
  toggle(id: ThreadInsightsSectionId): void;
  showAll(): void;
}
export interface ThreadInsightsSectionsMenuProps {
  visibility: ThreadInsightsSectionVisibility;
}
export interface ThreadInsightsSectionsContextMenuProps extends ThreadInsightsSectionsMenuProps {
  children: ReactNode;
}
