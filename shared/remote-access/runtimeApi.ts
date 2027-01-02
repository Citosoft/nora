import { REMOTE_ATTACHMENT_ROUTE } from "./attachments";
import { WORKBENCH_ROUTE } from "./workbench";
import { z } from "zod";
import { catalogResultSchema } from "@shared/conversations/catalog";
import { botAvatarSchema, botIdSchema, BOT_NAME_MAX, BOT_ROLE_MAX } from "@shared/bots/contracts";
import { messageAttachmentsShape } from "@shared/conversations/messageAttachments";
import { submitConversationCommandSchema, commandReceiptSchema, conversationEventSchema, providerBindingSchema, requestResponseSchema, runSchema } from "@shared/conversations/contracts";
import { conversationSummarySchema, eventPageSchema, headerSchema, readResultSchema, timelinePageSchema } from "@shared/conversations/gateway";
import { REMOTE_LIMITS } from "./constants";
import { providerKindSchema } from "@shared/providers/providerKinds";
import { inboxCommandSchema, inboxSnapshotSchema } from "@shared/inbox/contracts";
import { approvalEnvelopeSchema, approvalIdSchema, respondApprovalRequestSchema } from "@shared/org-server/approvals";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { orgIdSchema } from "@shared/org-server/organizations";
import { serverOriginSchema } from "@shared/org-server/serverTokens";
import { postSharedThreadMessagesResponseSchema, sharedThreadDetailResponseSchema, sharedThreadIdSchema } from "@shared/org-server/threads";
import { runtimeEnvironmentSchema, runtimeNameSchema } from "./directory";

/**
 * Versioned `/v1` runtime API served by a user-owned Nora runtime behind its tunnel. Shared by the desktop host, a future
 * headless host and the web/mobile client. Conversation payloads reuse the conversation gateway's own schemas.
 */
const id = z.string().min(1).max(512);
const cursor = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

export const RUNTIME_CAPABILITIES = ["conversations.read", "conversations.create", "messages.send", "actions.decide",
  "tasks.cancel", "tasks.list", "events.replay", "realtime", "bots.chat", "inbox.read", "inbox.update", "org.approvals", "org.threads", "settings.manage", "bots.manage", "providers.configure", "attachments.upload", "messages.attachments", "conversations.update", "providers.usage", "bots.routines", "bots.notifications", "threads.control", "workspaces.add", "agents.sign-in", "workspace.files", "workspace.terminals", "bots.definitions", "routines.manage", "bots.allowance", "software.update", "connectors.manage"] as const;
/** Unknown capabilities from newer runtimes are tolerated by clients; they only act on the ones they know. */
export const runtimeCapabilitySchema = z.string().min(1).max(64);

export const anonymousRuntimeInfoSchema = z.object({ apiVersion: z.number().int().positive() }).strict();
export const runtimeInfoSchema = z.object({
  apiVersion: z.number().int().positive(),
  runtimeVersion: z.string().min(1).max(64),
  name: runtimeNameSchema,
  environment: runtimeEnvironmentSchema,
  environmentId: id,
  capabilities: z.array(runtimeCapabilitySchema).max(64),
  cursor
}).strict();

export const remoteProjectSchema = z.object({ id, name: z.string().min(1), kind: z.enum(["personal", "folder", "repository"]) }).strict();
export const projectsResponseSchema = z.object({ projects: z.array(remoteProjectSchema) }).strict();
/** Which of the bot's chats this is: a global bot has one chat for every workspace, a workspace bot one per workspace. */
export const remoteBotScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("global") }).strict(),
  z.object({ kind: z.literal("workspace"), workspaceId: id }).strict()
]);
/** A bot the user can chat with from a remote client; the working workspace is chosen by the runtime, never by the client. */
export const remoteBotSchema = z.object({
  id: botIdSchema,
  name: z.string().min(1).max(BOT_NAME_MAX),
  role: z.string().max(BOT_ROLE_MAX),
  avatar: botAvatarSchema,
  scope: remoteBotScopeSchema,
  /** The bot's existing direct chat, or null until the first message starts one. */
  chatConversationId: id.nullable(),
  /** The newest message in that chat, sent only to clients that ask with `include=lastMessage`: older ones reject unknown fields. */
  lastMessage: z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(REMOTE_LIMITS.botPreviewLength), at: z.string() }).strict().nullable().optional()
}).strict();
export const botsQuerySchema = z.object({ include: z.literal("lastMessage").optional() }).strict();
export const botsResponseSchema = z.object({ bots: z.array(remoteBotSchema) }).strict();
export const conversationsResponseSchema = z.object({ conversations: z.array(conversationSummarySchema) }).strict();
export const conversationDetailResponseSchema = z.object({ header: headerSchema, timeline: timelinePageSchema }).strict();
export const timelineResponseSchema = z.object({ page: timelinePageSchema }).strict();

export const providerOptionsQuerySchema = z.object({ projectId: id }).strict();
export const providerOptionsResponseSchema = z.object({
  providers: z.array(z.object({ label: z.string(), result: catalogResultSchema }).strict()),
  defaultBinding: providerBindingSchema.nullable()
}).strict();

/** Plan limits for one provider. The signed-in account is deliberately not part of the contract. */
export const remoteProviderUsageSchema = z.object({
  kind: providerKindSchema, label: z.string(), status: z.enum(["available", "unavailable", "error"]),
  windows: z.array(z.object({ id: z.string(), period: z.enum(["session", "weekly", "monthly"]), label: z.string(),
    percentLeft: z.number().min(0).max(100), resetsLabel: z.string().nullable() }).strict()),
  details: z.array(z.object({ label: z.string(), value: z.string() }).strict()),
  /** Why usage could not be read, or what is missing from it. */
  notice: z.string().nullable(), fetchedAt: z.string()
}).strict();
export const providerUsageResponseSchema = z.object({ providers: z.array(remoteProviderUsageSchema) }).strict();

export const createConversationRequestSchema = z.object({
  commandId: id, conversationId: id, projectId: id, title: z.string().trim().min(1).max(200),
  /** Omitted: the runtime resolves the same default model binding the desktop uses for a new thread. */
  provider: providerBindingSchema.optional()
}).strict();
/** Body for `POST /v1/bots/:botId/chat`; the runtime resolves the bot's home workspace, provider and title. */
export const createBotChatRequestSchema = z.object({ commandId: id, conversationId: id, scope: remoteBotScopeSchema }).strict();
/** `attachments` are files returned by `/v1/attachments`; sent only to runtimes that list `messages.attachments`. */
export const sendMessageRequestSchema = z.object({ commandId: id, runId: id, instruction: z.string().trim().max(100_000),
  attachments: messageAttachmentsShape.attachments,
  providerChange: submitConversationCommandSchema.shape.providerChange }).strict()
  .refine((request) => !!request.instruction || !!request.attachments?.length, "Enter a message or attach a file.");
export const actionDecisionRequestSchema = z.object({ commandId: id, conversationId: id, response: requestResponseSchema }).strict();
/** Body for `POST /v1/conversations/:id/update`; sent only to runtimes that list `conversations.update`. */
export const updateConversationRequestSchema = z.object({ commandId: id, change: z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("rename"), title: z.string().trim().min(1).max(200) }).strict(),
  z.object({ kind: z.literal("archive") }).strict(),
  z.object({ kind: z.literal("unarchive") }).strict()
]) }).strict();
export const cancelTaskRequestSchema = z.object({ commandId: id, conversationId: id }).strict();
export const commandResponseSchema = z.object({ receipt: commandReceiptSchema }).strict();
/**
 * Reply to `POST /v1/threads/read`. That route and `POST /v1/threads/execute` take the conversation gateway's own read and
 * execute requests, so another desktop controls threads as this one does; sent only to runtimes that list `threads.control`.
 */
export const threadReadResponseSchema = z.object({ result: readResultSchema }).strict();

export const remoteTaskSchema = z.object({
  conversationId: id,
  conversationTitle: z.string().min(1),
  projectId: id,
  run: runSchema.pick({ id: true, state: true, createdAt: true, updatedAt: true, failure: true }),
  /** The user's words for the run, truncated for list display. */
  label: z.string().max(240),
  pendingRequestCount: cursor
}).strict();
export const tasksResponseSchema = z.object({ tasks: z.array(remoteTaskSchema) }).strict();
export const eventsResponseSchema = eventPageSchema;
/** The same inbox the desktop shows, built on the runtime; clients answer requests through `/v1/actions/:id/decision`. */
export const inboxResponseSchema = inboxSnapshotSchema;
export const inboxCommandRequestSchema = z.object({ command: inboxCommandSchema }).strict();
export const respondOrgApprovalRemoteRequestSchema = z.object({
  server: serverOriginSchema,
  orgId: orgIdSchema,
  approvalId: approvalIdSchema,
  input: respondApprovalRequestSchema
}).strict();
export const respondOrgApprovalRemoteResponseSchema = approvalEnvelopeSchema;
export const replyOrgThreadRemoteRequestSchema = z.object({
  server: serverOriginSchema,
  orgId: orgIdSchema,
  threadId: sharedThreadIdSchema,
  body: z.string().trim().min(1).max(ORG_LIMITS.sharedThreadMessageBodyMaxLength)
}).strict();
export const replyOrgThreadRemoteResponseSchema = postSharedThreadMessagesResponseSchema;
export const readOrgThreadRemoteQuerySchema = z.object({
  server: serverOriginSchema,
  orgId: orgIdSchema,
  threadId: sharedThreadIdSchema
}).strict();
export const readOrgThreadRemoteResponseSchema = sharedThreadDetailResponseSchema;
export const realtimeTicketResponseSchema = z.object({ ticket: z.string().min(32).max(128), expiresAt: z.string().datetime() }).strict();

export const runtimeApiErrorCodeSchema = z.enum(["unauthenticated", "forbidden", "not-found", "invalid", "conflict", "expired",
  "cursor-unavailable", "unavailable", "rate-limited", "too-large"]);
export const runtimeApiErrorSchema = z.object({ error: z.object({ code: runtimeApiErrorCodeSchema, message: z.string().min(1).max(500) }).strict() }).strict();

export const eventsQuerySchema = z.object({
  after: z.coerce.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  conversationId: id.optional(),
  limit: z.coerce.number().int().min(1).max(REMOTE_LIMITS.eventPageLimit).optional()
}).strict();
export const timelineQuerySchema = z.object({
  before: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  limit: z.coerce.number().int().min(1).max(REMOTE_LIMITS.timelinePageLimit).optional()
}).strict();
export const conversationsQuerySchema = z.object({ projectId: id.optional(), settled: z.enum(["true", "false"]).optional() }).strict();

/** Realtime socket protocol (`/v1/realtime?ticket=`); every message is one JSON object discriminated by `type`. */
export const realtimeClientMessageSchema = z.discriminatedUnion("type", [
  /** Starts (or replaces) the socket's subscription after `after`; optionally one conversation only. */
  z.object({ type: z.literal("subscribe"), after: cursor, conversationId: id.optional() }).strict(),
  /** Re-authenticates with a fresh single-use ticket before `authExpiresAt`. */
  z.object({ type: z.literal("auth"), ticket: z.string().min(32).max(128) }).strict(),
  z.object({ type: z.literal("ping") }).strict()
]);
export const realtimeServerMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready"), cursor, authExpiresAt: z.string().datetime() }).strict(),
  z.object({ type: z.literal("authenticated"), authExpiresAt: z.string().datetime() }).strict(),
  z.object({ type: z.literal("event"), event: conversationEventSchema }).strict(),
  /** The stream cannot continue in order (backpressure or an unknown cursor); catch up from `cursor` over `GET /v1/events`. */
  z.object({ type: z.literal("resync"), cursor }).strict(),
  z.object({ type: z.literal("pong") }).strict(),
  z.object({ type: z.literal("error"), code: runtimeApiErrorCodeSchema, message: z.string().min(1).max(500) }).strict()
]);

export const RUNTIME_ROUTES = Object.freeze({
  attachments: REMOTE_ATTACHMENT_ROUTE,
  info: "/v1/runtime/info",
  projects: "/v1/projects",
  providerOptions: "/v1/provider-options",
  providerUsage: "/v1/provider-usage",
  bots: "/v1/bots",
  settings: "/v1/settings",
  botSettings: "/v1/bot-settings",
  botChat: (botId: string) => `/v1/bots/${encodeURIComponent(botId)}/chat`,
  botRoutines: (botId: string) => `/v1/bots/${encodeURIComponent(botId)}/routines`,
  botNotifications: (botId: string) => `/v1/bots/${encodeURIComponent(botId)}/notifications`,
  conversations: "/v1/conversations",
  conversation: (conversationId: string) => `/v1/conversations/${encodeURIComponent(conversationId)}`,
  timeline: (conversationId: string) => `/v1/conversations/${encodeURIComponent(conversationId)}/timeline`,
  messages: (conversationId: string) => `/v1/conversations/${encodeURIComponent(conversationId)}/messages`,
  updateConversation: (conversationId: string) => `/v1/conversations/${encodeURIComponent(conversationId)}/update`,
  decision: (requestId: string) => `/v1/actions/${encodeURIComponent(requestId)}/decision`,
  cancel: (runId: string) => `/v1/tasks/${encodeURIComponent(runId)}/cancel`,
  tasks: "/v1/tasks",
  workspaces: "/v1/workspaces",
  botDefinitions: "/v1/bots/definitions",
  computerRoutines: "/v1/bots/routines",
  botAllowance: "/v1/bots/allowance",
  workbench: WORKBENCH_ROUTE,
  terminalStream: "/v1/terminals/stream",
  agentAccounts: "/v1/agents/accounts",
  software: "/v1/software",
  connectors: "/v1/connectors",
  threadHost: "/v1/threads/host",
  threadExecute: "/v1/threads/execute",
  threadRead: "/v1/threads/read",
  inbox: "/v1/inbox",
  inboxOrgApproval: "/v1/inbox/org-approval",
  inboxOrgThread: "/v1/inbox/org-thread",
  inboxOrgThreadReply: "/v1/inbox/org-thread-reply",
  events: "/v1/events",
  ticket: "/v1/realtime/ticket",
  realtime: "/v1/realtime"
});
