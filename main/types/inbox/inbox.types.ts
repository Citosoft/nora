import type { BrowserWindow, NativeImage } from "electron";
import type { ConversationHeader, ConversationHistoryPage, ConversationSummary, HistoryQuery } from "@shared/types/conversation/queries.types";
import type { EventSubscription } from "@main/types/execution/engine.types";
import type { ConversationInvocation } from "@main/types/execution/gateway.types";
import type { LoopRun } from "@shared/types/loop.types";
import type { AttentionNotice } from "@shared/types/conversation/attention.types";
import type { InboxAlertSource, InboxCommand, InboxConnectorSource, InboxItem, InboxLedger, InboxOrgApprovalSource, InboxOrgThreadSource, InboxSnapshot, InboxTarget } from "@shared/types/inbox/inbox.types";
import type { ComputerInbox, ComputerInboxesReply } from "@shared/types/inbox/computers.types";
import type { RemoteRuntimesService } from "@main/types/remote-runtimes/service.types";
import type { InboxReply } from "@shared/ipc/types/inboxGateway.types";

/** The slice of the execution host the inbox reads; it never executes commands. */
export interface InboxHost {
  subscribe(subscription: EventSubscription): () => void;
  eventCursor(): number;
  summaries(): ConversationSummary[];
  header(conversationId: string): ConversationHeader | null;
  conversationHistory(query: HistoryQuery): ConversationHistoryPage;
}
export interface InboxLedgerStore {
  /** Null when no ledger has been saved yet; throws only for unexpected read failures. */
  read(): InboxLedger | null;
  write(ledger: InboxLedger): void;
}
export interface InboxServiceDeps {
  respondWorkflow?(id: string, approved: boolean): void;
  host: InboxHost;
  ledger: InboxLedgerStore;
  /** Every stored workflow run across the open projects, read once when the inbox starts. */
  listWorkflowRuns(): Promise<LoopRun[]>;
  /** The native workspace a shell project belongs to, if any. */
  workspaceForProject(projectId: string): string | null;
  connectors(): InboxConnectorSource[];
  /** App alerts firing right now. */
  alerts(): InboxAlertSource[];
  /** Pending organisation approvals waiting on the user. */
  orgApprovals?: () => InboxOrgApprovalSource[];
  /** Unread shared organisation threads for the user. */
  orgThreads?: () => InboxOrgThreadSource[];
  now(): string;
  setTimeout(callback: () => void, delayMs: number): { cancel(): void };
}
export interface InboxService {
  snapshot(): InboxSnapshot;
  execute(command: InboxCommand): InboxSnapshot;
  /** Receives every change the snapshot goes through; returns an unsubscribe function. */
  subscribe(listener: (snapshot: InboxSnapshot) => void): () => void;
  observeWorkflowRun(run: LoopRun): void;
  forgetWorkflowRun(runId: string): void;
  /** Re-reads connectors after they change. */
  refreshConnectors(): void;
  refreshAlerts(): void;
  refreshOrgApprovals(): void;
  refreshOrgThreads(): void;
  start(): () => void;
}
/** Which inbox items a watcher announces as they arrive. */
export interface InboxArrivalWatch {
  inbox: Pick<InboxService, "snapshot" | "subscribe">;
  select(snapshot: InboxSnapshot): readonly InboxItem[];
}
export interface InboxNotice extends Omit<AttentionNotice, "conversationId"> { target: InboxTarget; }
export interface InboxNotifierDeps {
  inbox: Pick<InboxService, "snapshot" | "subscribe">;
  now(): string;
  /** Whether a desktop notification should be shown now (setting on and the window not focused). */
  shouldNotify(): boolean;
  notify(notice: InboxNotice): void;
  /** Needs-you items that are not snoozed, for the Dock or taskbar badge. */
  setBadge(count: number): void;
}
export interface DesktopInboxDeps {
  inbox: InboxNotifierDeps["inbox"];
  getMainWindow(): BrowserWindow | null;
  getAppIcon(): NativeImage | string | undefined;
  notificationsEnabled(): boolean;
  /** Whether to also announce what other computers need, when notifications are on. */
  computerNotificationsEnabled(): boolean;
  focusMainWindow(): void;
}
export interface DesktopInbox {
  /** Also announces and counts what the account's other computers need. */
  attachComputers(computers: ComputerInboxFeed): void;
  stop(): void;
}
/** Another computer's inbox with what a notification needs to say about it. */
export interface NamedComputerInbox extends ComputerInbox { name: string; online: boolean }
export interface ComputerInboxFeed {
  snapshot(): readonly NamedComputerInbox[];
  subscribe(listener: () => void): () => void;
}
export interface ComputersNotifierDeps extends Pick<InboxNotifierDeps, "now" | "shouldNotify" | "setBadge"> {
  computers: ComputerInboxFeed;
  notify(notice: InboxNotice, runtimeId: string): void;
}
export interface InboxIpcDeps {
  ipc: {
    handle(channel: string, handler: (event: ConversationInvocation, input: unknown) => Promise<InboxReply | ComputerInboxesReply>): void;
    removeHandler(channel: string): void;
  };
  inbox: Pick<InboxService, "snapshot" | "execute">;
  /** The inboxes of the account's other computers. */
  computers: Pick<RemoteRuntimesService, "inboxes" | "updateInbox">;
  isAllowedSender(event: ConversationInvocation): boolean;
}
