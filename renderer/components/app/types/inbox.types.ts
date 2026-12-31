import type { ReactNode } from "react";
import type { InboxBridge } from "@shared/ipc/types/inboxGateway.types";
import type { InboxCommand, InboxItem, InboxSnapshot, InboxTarget } from "@shared/types/inbox/inbox.types";
import type { ApprovalDecision, ApprovalDocumentEdit } from "@shared/types/org-server/approvals.types";
import type { ItemComputer } from "./remoteRuntimes.types";
import type { RequestResponse } from "@shared/types/conversation/contracts.types";

export interface InboxState { snapshot: InboxSnapshot; loading: boolean; error: string | null; }
/** Where thread views learn which threads have unread updates, and report the ones the user is looking at. */
export interface ThreadUnreadSource {
  unreadThreadIds(): readonly string[];
  markThreadRead(conversationId: string): void;
  subscribe(listener: () => void): () => void;
}
export interface InboxStore extends ThreadUnreadSource {
  state(): InboxState;
  /** Follows main's inbox while at least one caller is started; returns a stop function. */
  start(): () => void;
  /** Applies a mark; rejects with a user-meaningful message, which is also kept in state until the next success. */
  execute(command: InboxCommand): Promise<void>;
}
export interface InboxStoreDeps { client: Pick<InboxBridge, "list" | "execute" | "onChanged">; }

/** An inbox item and the computer it is on: null for this one. Item IDs can repeat between computers; `key` cannot. */
export interface PlacedInboxItem { key: string; item: InboxItem; computer: ItemComputer | null; }

/** Inbox views in the sidebar, each a filter of the same items. */
export type InboxView = "all" | "needs-you" | "updates" | "snoozed";
export interface InboxViewCount { view: InboxView; label: string; count: number; }
export interface InboxSection { id: "needs-you" | "updates" | "snoozed"; title: string; items: readonly PlacedInboxItem[]; }
export interface InboxListFilter { view: InboxView; workspaceId: string | null; query: string; }
export interface InboxSnoozeChoice { label: string; until: string; }

export interface InboxActions {
  open(item: InboxItem): void;
  respond(item: Extract<InboxItem, { kind: "request" }>, response: RequestResponse): Promise<void>;
  execute(command: InboxCommand): Promise<void>;
}
/** The actions for items on one computer: null for this one. */
export type InboxActionsFor = (runtimeId: string | null) => InboxActions;
export interface InboxOpenValue {
  /** Shows a target on the given computer, or on this one. What another computer cannot show here opens the inbox instead. */
  open(target: InboxTarget, runtimeId?: string | null): void;
}
export interface InboxOpenProviderProps { children: ReactNode; }
export interface InboxRowProps { item: InboxItem; now: string; actions: InboxActions; }
/** What rows on another computer need to know: where the item is, or null for this computer. */
export interface InboxRowPlace { computer: ItemComputer | null; }
/** Every item except waiting requests and organisation approvals, which each have their own interactive row. */
export type InboxEntryItem = Exclude<InboxItem, { kind: "request" | "org-approval" }>;
export interface InboxEntryRowProps extends InboxRowPlace { item: InboxEntryItem; now: string; actions: InboxActions; }
export interface InboxEntryMarkProps { item: InboxEntryItem; }
export interface InboxRequestRowProps extends InboxRowPlace { item: Extract<InboxItem, { kind: "request" }>; now: string; actions: InboxActions; }
export interface InboxOrgApprovalRowProps { item: Extract<InboxItem, { kind: "org-approval" }>; now: string; actions: InboxActions; }
export interface ApprovalRespondEdits {
  editedMessage?: string;
  editedDocuments?: ApprovalDocumentEdit[];
}
export interface InboxOrgApprovalReviewDialogProps {
  open: boolean;
  item: Extract<InboxItem, { kind: "org-approval" }>;
  initialDocumentIndex: number | null;
  comment: string;
  onCommentChange: (value: string) => void;
  submitting: ApprovalDecision | null;
  responded: ApprovalDecision | null;
  error: string | null;
  canRespond: boolean;
  onRespond: (decision: ApprovalDecision, edits?: ApprovalRespondEdits) => Promise<void>;
  onOpenLink: (url: string) => void;
  onClose: () => void;
}
export interface InboxSectionListProps { sections: readonly InboxSection[]; now: string; actionsFor: InboxActionsFor; emptyMessage: string; }
export interface InboxItemMenuProps extends InboxRowPlace { item: InboxItem; now: string; actions: InboxActions; }
export interface InboxSnoozeItemsProps { item: InboxItem; choices: readonly InboxSnoozeChoice[]; onSnooze(until: string): void; onUnsnooze(): void; }
/** How one non-request item reads in the list: an icon or avatar, a headline, a detail line and the main action. */
export interface InboxEntryPresentation { title: string; detail: string | null; tone: "default" | "warning" | "danger"; actionLabel: string; }
export interface InboxSidebarProps { collapsed: boolean; }
export interface InboxScope { workspaceName: string; workspaceOnly: boolean; setWorkspaceOnly(workspaceOnly: boolean): void; }
export interface InboxPageModel {
  view: InboxView;
  setView(view: InboxView): void;
  counts: readonly InboxViewCount[];
  sections: readonly InboxSection[];
  now: string;
  actionsFor: InboxActionsFor;
  query: string;
  setQuery(query: string): void;
  /** Null when no workspace is focused, so the inbox can only show everything. */
  scope: InboxScope | null;
  loading: boolean;
  error: string | null;
  /** Null when nothing in view is unread and can be marked now. */
  markAllRead: (() => void) | null;
}
