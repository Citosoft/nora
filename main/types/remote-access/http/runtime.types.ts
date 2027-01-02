import type { ComposerAttachment, SaveComposerAttachmentPayload } from "@shared/types/agentInput.types";
import type { RuntimeEnvironment } from "@shared/types/remote-access/directory.types";
import type { ExecutionHost } from "@main/execution/host";
import type { ConversationReadHost } from "@main/types/execution/gateway.types";
import type { RoutineRequests } from "@main/types/bots/routines.types";
import type { PhoneMutedBots } from "@main/types/inbox/phonePush.types";
import type { InboxService } from "@main/types/inbox/inbox.types";
import type { PersonalizationBridge, NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { BotAllowance } from "../botAllowance.types";
import type { SoftwareUpdates } from "@main/types/software-updates/service.types";
import type { AgentAccounts } from "../agentAccounts.types";
import type { RemoteConnectors } from "../connectors.types";
import type { RemoteWorkspaces } from "../workspaces.types";
import type { WorkbenchFiles, WorkbenchTerminals } from "../workbench.types";
import type { RemoteIdentity, RemoteTokenVerifier } from "../auth.types";
import type { ProviderUsageReader } from "../providerUsage.types";
import type { RemotePresenceRecorder } from "../presence.types";
import type { RemoteAuditEntry } from "@shared/types/remote-access/remoteAccess.types";
import type { Approval } from "@shared/types/org-server/approvals.types";
import type { ReadOrgThreadRemoteQuery, ReadOrgThreadRemoteResponse, ReplyOrgThreadRemoteRequest, ReplyOrgThreadRemoteResponse, RespondOrgApprovalRemoteRequest, RuntimeApiErrorCode, RealtimeServerMessage } from "@shared/types/remote-access/runtimeApi.types";

export type RemoteExecutionHost = ConversationReadHost & Pick<ExecutionHost, "environmentId" | "execute" | "eventCursor" | "subscribe">;
export interface RuntimeApiOptions {
  host: RemoteExecutionHost;
  inbox: Pick<InboxService, "snapshot" | "execute">;
  respondOrgApproval?(request: RespondOrgApprovalRemoteRequest): Promise<Approval>;
  readOrgThread?(query: ReadOrgThreadRemoteQuery): Promise<ReadOrgThreadRemoteResponse>;
  replyOrgThread?(request: ReplyOrgThreadRemoteRequest): Promise<ReplyOrgThreadRemoteResponse>;
  providerUsage?: ProviderUsageReader;
  /** The routines that run on this computer, for `bots.routines` and `routines.manage`. */
  routines?: RoutineRequests;
  /** How long bots may work here, for `bots.allowance`; only on servers. */
  botAllowance?: BotAllowance;
  /** Per-bot phone notifications for `bots.notifications`. */
  botNotifications?: { computerEnabled(): boolean; muted: PhoneMutedBots };
  boot(): NativeBoot;
  management?: Pick<PersonalizationBridge, "request">;
  attachments?: { save(payload: SaveComposerAttachmentPayload): Promise<ComposerAttachment> };
  /** Reads and updates Nora and the providers here, for `software.update`. */
  software?: Pick<SoftwareUpdates, "handle">;
  /** Signs in the agents here for `agents.sign-in`. */
  agentAccounts?: AgentAccounts;
  /** Answers and signs in the connectors here, for `connectors.manage`. */
  connectors?: Pick<RemoteConnectors, "handle">;
  /** Browses folders and adds workspaces for `workspaces.add`. */
  workspaces?: RemoteWorkspaces;
  /** Files and Git of this computer's workspaces, for `workspace.files`. */
  files?: Pick<WorkbenchFiles, "handle">;
  /** Shells in this computer's workspaces, for `workspace.terminals`. */
  terminals?: Pick<WorkbenchTerminals, "handle" | "attach">;
  runtimeVersion: string;
  environment: RuntimeEnvironment;
  name(): string;
  origins: readonly string[];
  verifier: RemoteTokenVerifier;
  /** Rejects after disable, sign-out, account switch or shutdown, including after an awaited authentication. */
  permits(identity: RemoteIdentity): boolean;
  record(entry: RemoteAuditEntry): void;
  /** Notes which signed-in devices reach this computer, for the desktop's device list. */
  presence: RemotePresenceRecorder;
  now(): number;
}
export interface RuntimeFailureDescription { code: RuntimeApiErrorCode; status: number; message: string; }
export interface RuntimeTicket { identity: RemoteIdentity; expiresAt: number; }
export interface RealtimeTickets {
  issue(identity: RemoteIdentity): { ticket: string; expiresAt: string };
  consume(ticket: string): RemoteIdentity | null;
  clear(): void;
}
export interface RuntimeApi {
  handle(request: Request): Promise<Response>;
  tickets: RealtimeTickets;
}
export interface SocketPeer<Message> {
  send(message: Message): boolean;
  /** Earlier messages are still being sent. */
  busy(): boolean;
  close(code: number): void;
  onMessage(listener: (text: string) => void): void;
  onClose(listener: () => void): void;
}
export type RealtimePeer = Omit<SocketPeer<RealtimeServerMessage>, "busy">;
export interface SocketAuthInput { options: Pick<RuntimeApiOptions, "permits" | "now">; tickets: RealtimeTickets; identity: RemoteIdentity; onExpired(): void }
export interface SocketAuth {
  allowed(): boolean;
  /** Starts the time left before a fresh ticket is needed, and says when that is. */
  arm(): string;
  /** Null when the ticket is not from the same device. */
  renew(ticket: string): string | null;
  stop(): void;
}
export interface RuntimeServer {
  port: number;
  close(): Promise<void>;
}
export interface RuntimeServerOptions extends RuntimeApiOptions {
  port: number | null;
  hostname(): string | null;
}
