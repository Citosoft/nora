import type { RemoteAttachmentRequest } from "@shared/types/remote-access/attachments.types";
import type { ComposerAttachment } from "@shared/types/agentInput.types";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { BotNotifications, BotRoutineActionRequest, RemoteRoutine } from "@shared/types/remote-access/botProfile.types";
import type { RemoteSettings, RemoteSettingsPatch, SaveRemoteBot } from "@shared/types/remote-access/management.types";
import type { InboxCommand, InboxSnapshot } from "@shared/types/inbox/inbox.types";
import type { z } from "zod";
import type { timelinePageSchema } from "@shared/conversations/gateway";
import type { CommandReceipt } from "@shared/types/conversation/contracts.types";
import type { ConversationEventPage, ConversationSummary } from "@shared/types/conversation/queries.types";
import type { Approval } from "@shared/types/org-server/approvals.types";
import type { ActionDecisionRequest, CancelTaskRequest, ConversationDetailResponse, CreateBotChatRequest, CreateConversationRequest, RealtimeTicketResponse,
  ProviderOptionsResponse, ProviderUsageResponse, ReadOrgThreadRemoteQuery, ReadOrgThreadRemoteResponse, RemoteBot, RemoteProject, RemoteTask, ReplyOrgThreadRemoteRequest, ReplyOrgThreadRemoteResponse, RespondOrgApprovalRemoteRequest, RuntimeInfo, SendMessageRequest, UpdateConversationRequest } from "@shared/types/remote-access/runtimeApi.types";
import type { FetchLike, TokenProvider } from "./http.types";

export type TimelinePage = z.infer<typeof timelinePageSchema>;

export interface RuntimeClientConfig {
  /** The runtime's tunnel hostname from the directory, e.g. `abc123.remote.withnora.run`. */
  hostname: string;
  getToken: TokenProvider;
  fetch: FetchLike;
  timeoutMs: number;
  commandTimeoutMs: number;
  /** Names this device in the desktop's device list; null leaves the desktop to work it out. */
  clientLabel?: string | null;
}

export interface ConversationListQuery {
  projectId?: string;
  settled?: boolean;
}
export interface TimelineQuery {
  before?: number;
  limit?: number;
}
export interface EventsQuery {
  after: number;
  conversationId?: string;
  limit?: number;
}

/** Typed client for one runtime's `/v1` API. Every call fetches a fresh Clerk token and validates the reply. */
export interface RuntimeClient {
  readonly origin: string;
  info(): Promise<RuntimeInfo>;
  uploadAttachment(request: RemoteAttachmentRequest): Promise<ComposerAttachment>;
  providerOptions(projectId: string): Promise<ProviderOptionsResponse>;
  /** Plan limits per provider; requires `providers.usage`. */
  providerUsage(): Promise<ProviderUsageResponse>;
  projects(): Promise<RemoteProject[]>;
  bots(): Promise<RemoteBot[]>;
  settings(): Promise<RemoteSettings>;
  updateSettings(patch: RemoteSettingsPatch): Promise<RemoteSettings>;
  botSettings(): Promise<BotDefinition[]>;
  saveBot(input: SaveRemoteBot): Promise<BotDefinition[]>;
  /** A bot's routines; requires `bots.routines`. */
  botRoutines(botId: string): Promise<RemoteRoutine[]>;
  /** Pauses, resumes or starts one, and returns the updated list. */
  updateBotRoutine(botId: string, request: BotRoutineActionRequest): Promise<RemoteRoutine[]>;
  /** Whether a bot notifies the user's phones; requires `bots.notifications`. */
  botNotifications(botId: string): Promise<BotNotifications>;
  setBotNotifications(botId: string, enabled: boolean): Promise<BotNotifications>;
  conversations(query?: ConversationListQuery): Promise<ConversationSummary[]>;
  conversation(conversationId: string): Promise<ConversationDetailResponse>;
  timeline(conversationId: string, query: TimelineQuery): Promise<TimelinePage>;
  tasks(): Promise<RemoteTask[]>;
  events(query: EventsQuery): Promise<ConversationEventPage>;
  realtimeTicket(): Promise<RealtimeTicketResponse>;
  realtimeUrl(ticket: string): string;
  createConversation(request: CreateConversationRequest): Promise<CommandReceipt>;
  createBotChat(botId: string, request: CreateBotChatRequest): Promise<CommandReceipt>;
  sendMessage(conversationId: string, request: SendMessageRequest): Promise<CommandReceipt>;
  decideAction(requestId: string, request: ActionDecisionRequest): Promise<CommandReceipt>;
  cancelTask(runId: string, request: CancelTaskRequest): Promise<CommandReceipt>;
  /** Renames, archives or restores a chat; requires `conversations.update`. */
  updateConversation(conversationId: string, request: UpdateConversationRequest): Promise<CommandReceipt>;
  /** The runtime's inbox; requires the `inbox.read` capability. */
  inbox(): Promise<InboxSnapshot>;
  /** Applies a read, done or snooze mark; requires `inbox.update`. */
  updateInbox(command: InboxCommand): Promise<InboxSnapshot>;
  /** Answers an organisation approval; requires `org.approvals`. */
  respondOrgApproval(request: RespondOrgApprovalRemoteRequest): Promise<Approval>;
  readOrgThread(query: ReadOrgThreadRemoteQuery): Promise<ReadOrgThreadRemoteResponse>;
  replyOrgThread(request: ReplyOrgThreadRemoteRequest): Promise<ReplyOrgThreadRemoteResponse>;
}
