import { externalSessionOriginSchema } from "./externalSessions";
import { z } from "zod";
import { providerConnectionSchema } from "@shared/providers/account";
import { providerKindSchema } from "@shared/providers/providerKinds";
import { conversationReviewSchema } from "./review";
import { turnUndoModeSchema, turnUndoStateSchema } from "./turnUndo";
import { roleSelectionSchema, roleSnapshotSchema } from "@shared/personalization/contracts";
import { threadReferenceSchema } from "./references";
import { messageAttachmentsShape } from "./messageAttachments";
import { mcpAppCallSchema } from "./mcpApp";
import { botAuthorSchema, botIdSchema, botSnapshotSchema, groupRequestSchema, groupSchema, directSchema, directRequestSchema } from "@shared/bots/contracts";
import { additionalDirectoriesSchema } from "./additionalDirectories";
import { runBudgetSchema } from "./budget";

const id = z.string().min(1).max(512);
const time = z.string().datetime();
export const promptSuggestionSchema = z.string().trim().min(1).max(4000);
export const providerBindingSchema = z.object({
  /** Connection captured when this binding starts; missing historical metadata is unknown. */
  connection: providerConnectionSchema.optional(),
  kind: providerKindSchema,
  instanceId: id,
  model: id,
  reasoning: z.string().nullable(),
  permissionPolicy: id,
  /** Default model for subagents the runtime spawns, for runtimes that accept one; absent uses the runtime's own default. */
  subagentModel: id.optional()
}).strict();
export const workspaceRefSchema = z.object({
  projectId: id,
  environmentId: id,
  checkoutId: id,
  path: z.string().min(1),
  branch: z.string(),
  versionControl: z.enum(["git", "none"]).optional(),
  access: z.enum(["read", "write"])
}).strict();
export const failureSchema = z.object({
  code: z.enum(["authentication", "usage-limit", "provider", "host", "disconnected", "uncertain", "unsupported"]),
  message: z.string().min(1),
  retryable: z.boolean(),
  resetsAt: z.string().datetime().optional()
}).strict();
export const usageSchema = z.object({
  /** Total prompt tokens, including cache reads and writes. */
  inputTokens: z.number().int().nonnegative(),
  cachedInputTokens: z.number().int().nonnegative().optional(),
  cacheCreationInputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative()
}).strict();
/** Spend a runtime itself reports for one turn; an estimate from the provider, never a billing statement. */
export const costSchema = z.object({
  amount: z.number().nonnegative().finite(),
  /** ISO 4217 code as the runtime reported it. */
  currency: z.string().regex(/^[A-Z]{3}$/)
}).strict();
/** How full the native model context is, as reported by the runtime after its latest model request. */
export const contextUsageSchema = z.object({
  usedTokens: z.number().int().nonnegative(),
  windowTokens: z.number().int().positive(),
  /** Prompt tokens of the latest request, including cached ones. */
  inputTokens: z.number().int().nonnegative(),
  cachedInputTokens: z.number().int().nonnegative(),
  /** Absent when the provider does not report cache writes separately. */
  cacheCreationInputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative(),
  /** Conservative expiry estimate from runtime-reported cache lifetime; absent when unknown. */
  promptCacheExpiresAt: z.string().datetime().optional(),
  autoCompactThreshold: z.number().int().positive().optional(),
  updatedAt: z.string().datetime()
}).strict();
/** A run the user can ask for that compacts the runtime's context instead of delivering an instruction. */
export const submitActionSchema = z.literal("compact");
/**
 * A run that does something other than deliver the user's instruction: `compact` compacts the runtime's context;
 * `background-task` carries a turn the runtime started by itself, such as reporting a background task that finished.
 * Only the host creates `background-task` runs, so commands cannot submit one.
 */
export const runActionSchema = z.enum(["compact", "background-task"]);
/** Run actions every released phone app can parse; others are left off runs the runtime API serves until phones learn them. */
export const REMOTE_RUN_ACTIONS: ReadonlySet<string> = new Set(["compact"]);
/** The chat message a branch started from, saved when it was made so the branch can say where it came from after the chat moves on. */
export const chatBranchOriginSchema = z.object({ itemId: id, role: z.enum(["user", "assistant"]), authorName: z.string().nullable(), excerpt: z.string().max(600), createdAt: time }).strict();
/** A side chat off a bot or group chat: `from` is null for a blank branch. */
export const chatBranchSchema = z.object({ from: chatBranchOriginSchema.nullable() }).strict();
export const conversationSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("task"), projectId: id, path: z.string().min(1) }).strict(),
  /** An interactive task-import thread: gets only the chosen connectors alongside Nora's task, bot, and routine tools. */
  z.object({ kind: z.literal("task-import"), projectId: id, connectorIds: z.array(z.uuid()).min(1).max(50) }).strict(),
  z.object({ kind: z.literal("workflow"), projectId: id, runId: id, stageId: id }).strict(),
  /** An app's builder thread: its agent gets the builder guidance, and edits the app once `create_app` names it (null until then). `connectorIds` limits the connectors it is handed. */
  z.object({ kind: z.literal("app"), appId: id.nullable(), connectorIds: z.array(z.uuid()).max(50).optional() }).strict(),
  /** A worker thread Nora or a bot started (start_thread) to do one part of its parent thread's job; it reports back and cannot start workers itself. */
  z.object({ kind: z.literal("worker") }).strict(),
  /** An ephemeral side chat (/btw or /side) opened alongside a thread without modifying the main thread's context. */
  z.object({ kind: z.literal("side-chat") }).strict()
]);
/** What finished looks like for a work thread, in a sentence or two; given to its agent and shown to the user. */
export const doneCriteriaSchema = z.string().trim().min(1).max(1_000);
/** Most messages one thread keeps pinned, and how much of each one's text the pin keeps. */
export const PINNED_MESSAGES_LIMIT = 50;
export const PINNED_MESSAGE_TEXT_LIMIT = 600;
/** A message the user pinned, copied when pinned so it shows even while that part of the transcript is not loaded. */
export const pinnedMessageSchema = z.object({
  itemId: id,
  role: z.enum(["user", "assistant"]),
  text: z.string().max(PINNED_MESSAGE_TEXT_LIMIT),
  author: botAuthorSchema.optional(),
  messageAt: time,
  pinnedAt: time
}).strict();
/** Deferred native session fork metadata: consumed by the provider on the forked thread's first turn, then cleared. */
export const pendingForkSchema = z.object({
  sourceNativeConversationId: id,
  /** Provider-native message UUID to truncate/resume the forked session at (for example Claude's `resumeSessionAt`). */
  resumeSessionAt: id.optional()
}).strict();
export const conversationSchema = z.object({
  id,
  origin: externalSessionOriginSchema.optional(),
  source: conversationSourceSchema.optional(),
  role: roleSnapshotSchema.nullable().optional(),
  /** Set when the thread runs as a bot; such threads carry no role guidance. */
  bot: botSnapshotSchema.optional(),
  /** Set for a group chat; its members answer in child threads coordinated by Nora. */
  group: groupSchema.optional(),
  /** Set for a bot's direct-message chat; its tasks run in child work threads coordinated by Nora. */
  direct: directSchema.optional(),
  /** Set on a side chat the user branched off a bot or group chat; the chat never routes its own messages into it. */
  chatBranch: chatBranchSchema.optional(),
  title: z.string().min(1),
  /** Set on a work thread started with completion criteria (a bot's worker, or a direct chat's task). */
  done: doneCriteriaSchema.optional(),
  workspace: workspaceRefSchema,
  /** Additional absolute directory roots attached to this thread alongside the primary workspace. */
  additionalDirectories: additionalDirectoriesSchema.optional(),
  provider: providerBindingSchema,
  parentId: id.nullable(),
  nativeConversationId: id.nullable(),
  /** Set on a forked thread until its provider binds a new native session on the first turn. */
  pendingFork: pendingForkSchema.optional(),
  /** Retain a transition handoff until a provider confirms accepting its first turn. */
  pendingHandoffRunId: id.optional(),
  // Settled threads retain the existing persisted archive field so their saved history needs no migration.
  archivedAt: time.nullable(),
  /** Reopening restarts the automatic-settlement grace period without changing last activity. */
  reopenedAt: time.optional(),
  createdAt: time,
  updatedAt: time,
  queuePaused: z.boolean(),
  /** A queued run explicitly promoted to start next (e.g. via force-steer) once an active turn finishes stopping. */
  priorityRunId: id.optional(),
  /** Messages the user pinned, oldest pin first; absent until the first pin. */
  pinnedMessages: z.array(pinnedMessageSchema).max(PINNED_MESSAGES_LIMIT).optional(),
  /** Latest native context occupancy; null once compaction leaves it unknown, absent when never reported. */
  context: contextUsageSchema.nullable().optional()
}).strict();
export const runSchema = z.object({
  id,
  conversationId: id,
  /** The user's words; empty only when the run carries attachments (checked when the command is decided). */
  instruction: z.string(),
  ...messageAttachmentsShape,
  provider: providerBindingSchema.optional(),
  /** Saved once when continuing in a fresh provider session; never replay native tool state. */
  handoff: z.object({ previousProvider: providerBindingSchema, previousNativeConversationId: id.nullable(), reference: threadReferenceSchema, context: z.string().max(16_000) }).strict().optional(),
  action: runActionSchema.optional(),
  /** A direct-chat message that must work in this workspace, whatever the chat's working workspace is; routine runs set it. */
  workspaceId: id.optional(),
  /** The user's own words when the instruction wraps them for a chat's work thread; chat views show this instead. */
  chatText: z.string().regex(/\S/).optional(),
  /** Automatic compaction must be skipped if provider submission misses this deadline. */
  compactionDeadline: time.optional(),
  /** Optional spending / token budget caps applied to this run when the provider supports them. */
  budget: runBudgetSchema.optional(),
  state: z.enum(["queued", "starting", "running", "awaiting-approval", "awaiting-input", "stopping", "completed", "failed", "interrupted", "recovering"]),
  attemptId: id,
  nativeTurnId: id.nullable(),
  createdAt: time,
  updatedAt: time,
  // Older persisted turns can recover their start from the instruction timeline item.
  startedAt: time.optional(),
  steering: z.enum(["pending", "unconfirmed"]).optional(),
  promptSuggestion: promptSuggestionSchema.optional(),
  failure: failureSchema.nullable(),
  usage: usageSchema.nullable(),
  /** Provider-reported spend for this turn; absent when the runtime reports none or this turn's share is unknown. */
  cost: costSchema.optional(),
  /** Model id the runtime reports actually answered, which can differ from the requested alias (for example "opus"). */
  servedModel: id.optional(),
  review: z.enum(["pending", "ready", "unavailable"])
}).strict();
const itemBase = { id, runId: id, createdAt: time };
export const toolStateSchema = z.enum(["running", "completed", "failed", "declined", "interrupted", "unconfirmed"]);
export const toolWebSourceSchema = z.object({
  url: z.string().min(1).max(4_096),
  title: z.string().min(1).max(512).optional()
}).strict();
export const toolDetailsSchema = z.object({
  category: z.enum(["command", "integration", "search", "file", "image", "agent", "wait", "other"]),
  input: z.string().optional(), detail: z.string().optional(), parentId: z.string().optional(), patch: z.string().optional(),
  durationMs: z.number().nonnegative().optional(), exitCode: z.number().int().optional(),
  /** The skill this call used: `loaded` when the runtime reports loading it, `read` when its SKILL.md was read directly. */
  skill: z.object({ name: z.string().min(1), evidence: z.enum(["loaded", "read"]) }).strict().optional(),
  /** Set when the MCP server declared an interactive widget (MCP Apps) for this tool. */
  app: mcpAppCallSchema.optional(),
  /** Files the tool wrote or delivered on the owning host; views preview or open them through the item, never by path alone. */
  outputFiles: z.array(z.object({ path: z.string().min(1).max(32_768) }).strict()).min(1).max(50).optional(),
  /** Web pages returned or opened by a web search or fetch tool, validated as http(s) URLs. */
  webSources: z.array(toolWebSourceSchema).min(1).max(100).optional()
}).strict();
export const approvalDetailsSchema = z.object({
  kind: z.enum(["command", "files", "network", "tool"]),
  command: z.string().optional(), workingDirectory: z.string().optional(), reason: z.string().optional(),
  paths: z.array(z.string()).optional(), target: z.string().optional(), input: z.string().optional(),
  /** Safe http(s) URL the user can open in their browser for URL-mode MCP elicitation. */
  url: z.string().optional()
}).strict();
/** One forwarded text or thinking block from a subagent's own conversation. */
export const subagentTranscriptEntrySchema = z.object({
  kind: z.enum(["text", "thinking"]),
  text: z.string()
}).strict();
export const timelineItemSchema = z.discriminatedUnion("kind", [
  z.object({ ...itemBase, kind: z.literal("message"), role: z.enum(["user", "assistant"]), text: z.string(), complete: z.boolean(),
    /** Provider-native message UUID (for example Claude's `SDKAssistantMessage.uuid`) for forking at this message. */
    nativeMessageId: id.optional(),
    /** The bot that wrote an assistant message in a group or direct chat. */
    author: botAuthorSchema.optional(),
    /** The child thread that did the work behind a chat reply. */
    workThreadId: id.optional(),
    /** For a user message: the user's own words when the instruction wraps them; chat views show this instead of `text`. */
    chatText: z.string().optional(),
    /** For a user message: the files and referenced chats sent with it, shown beside the text. */
    ...messageAttachmentsShape }).strict(),
  z.object({ ...itemBase, kind: z.literal("reasoning"), text: z.string(), complete: z.boolean() }).strict(),
  z.object({ ...itemBase, kind: z.literal("tool"), label: z.string(), output: z.string(), state: toolStateSchema, details: toolDetailsSchema.optional() }).strict(),
  z.object({
    ...itemBase,
    kind: z.literal("milestone"),
    text: z.string(),
    /** Present on provider/model handoff milestones so timelines can render structured provider badges. */
    transition: z.object({ from: providerBindingSchema, to: providerBindingSchema }).strict().optional()
  }).strict(),
  z.object({ ...itemBase, kind: z.literal("plan"), steps: z.array(z.object({ text: z.string(), state: z.enum(["pending", "running", "completed"]) }).strict()) }).strict(),
  /** A delegated agent run; tool items whose `details.parentId` equals `nativeId` are that agent's own activity. */
  z.object({ ...itemBase, kind: z.literal("subagent"), label: z.string(), nativeId: id, state: toolStateSchema,
    agentType: z.string().optional(), prompt: z.string().optional(), progress: z.string().optional(), result: z.string().optional(),
    /** The model the agent ran on, or the one requested until the runtime reports it. */
    model: z.string().optional(), effort: z.string().optional(),
    /** Forwarded assistant text and thinking blocks from the subagent's own conversation. */
    transcript: z.array(subagentTranscriptEntrySchema).max(200).optional() }).strict(),
  z.object({ ...itemBase, kind: z.literal("changes"), paths: z.array(z.string()), patches: z.record(z.string(), z.string().nullable()).optional(), attribution: z.enum(["turn", "workspace"]) }).strict(),
  /** `undo` is present once the user asks to undo this turn's file changes. */
  z.object({ ...itemBase, kind: z.literal("review"), result: conversationReviewSchema, undo: turnUndoStateSchema.optional() }).strict(),
  /** The model asked the user to sign in to an MCP connector, named as the runtime reports it; connection state is read live, never stored. */
  z.object({ ...itemBase, kind: z.literal("connector-sign-in"), server: z.string().min(1), reason: z.string().optional() }).strict()
]);
const requestBase = {
  id, runId: id, attemptId: id, nativeId: id,
  status: z.enum(["pending", "responding", "resolved", "expired"]),
  createdAt: time, expiresAt: time,
  title: z.string().min(1)
};
export const requestSchema = z.discriminatedUnion("kind", [
  z.object({ ...requestBase, kind: z.literal("approval"), details: approvalDetailsSchema.optional(),
    options: z.array(z.object({ id, label: z.string().min(1), intent: z.enum(["allow", "deny", "cancel"]).optional(),
      scope: z.enum(["once", "session", "persistent"]).optional(), description: z.string().optional(),
      /** Choosing this option also moves the thread to this permission policy, for the rest of the turn and later turns. */
      switchesPolicy: id.optional() }).strict()).min(1) }).strict(),
  z.object({ ...requestBase, kind: z.literal("question"), questions: z.array(z.object({ id, text: z.string(), options: z.array(z.string()), multiple: z.boolean(), allowOther: z.boolean().optional(), required: z.boolean().optional() }).strict()).min(1) }).strict()
]);
export const requestResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("approval"), optionId: id }).strict(),
  z.object({ kind: z.literal("question"), answers: z.record(z.string(), z.array(z.string()).min(1)) }).strict()
]);
/** Live work a provider keeps running between turns (background shells, monitors, agents). Full-replace lists only. */
export const backgroundTaskSchema = z.object({
  id,
  description: z.string().min(1),
  /** Provider-specific task kind when known (for example Claude's `task_type`). */
  kind: z.string().min(1).optional()
}).strict();
export const snapshotSchema = z.object({
  schemaVersion: z.literal(1),
  cursor: z.number().int().nonnegative(),
  conversation: conversationSchema,
  runs: z.array(runSchema),
  items: z.array(timelineItemSchema),
  requests: z.array(requestSchema),
  backgroundTasks: z.array(backgroundTaskSchema).default([])
}).strict();

const commandBase = { commandId: id, conversationId: id };
export const initialInstructionSchema = z.object({ runId: id, instruction: z.string().trim().min(1) }).strict();
export const createConversationCommandSchema = z.object({ initialInstruction: initialInstructionSchema.optional(), ...commandBase, kind: z.literal("create"), title: z.string().trim().min(1), done: doneCriteriaSchema.optional(), workspace: workspaceRefSchema, additionalDirectories: additionalDirectoriesSchema.optional(), provider: providerBindingSchema, parentId: id.nullable(), role: roleSelectionSchema.optional(), botId: botIdSchema.optional(), chatBranch: chatBranchSchema.optional(), group: groupRequestSchema.optional(), direct: directRequestSchema.optional(), source: conversationSourceSchema.optional(), externalSessionId: id.optional() }).strict();
export const submitConversationCommandSchema = z.object({ ...commandBase, kind: z.literal("submit"), runId: id, instruction: runSchema.shape.instruction, ...messageAttachmentsShape, action: submitActionSchema.optional(), compactionDeadline: time.optional(),
  /** Optional spending / token budget caps for this run. */
  budget: runBudgetSchema.optional(),
  /** Pins a direct-chat message to one workspace for this run only, leaving the chat's working workspace unchanged. */
  workspaceId: id.optional(),
  /** The user's own words when `instruction` wraps them; see the run's `chatText`. */
  chatText: runSchema.shape.chatText,
  providerChange: z.object({ expected: providerBindingSchema, next: providerBindingSchema }).strict().optional() }).strict();
export const conversationCommandSchema = z.discriminatedUnion("kind", [
  createConversationCommandSchema,
  submitConversationCommandSchema,
  z.object({ ...commandBase, kind: z.literal("edit-queued"), runId: id, instruction: runSchema.shape.instruction }).strict(),
  z.object({ ...commandBase, kind: z.literal("remove-queued"), runId: id }).strict(),
  /** Moves an unsent message before another queued one, or to the end when `beforeRunId` is null. */
  z.object({ ...commandBase, kind: z.literal("move-queued"), runId: id, beforeRunId: id.nullable() }).strict(),
  z.object({ ...commandBase, kind: z.literal("steer-queued"), runId: id, targetRunId: id }).strict(),
  z.object({ ...commandBase, kind: z.literal("force-steer-queued"), runId: id }).strict(),
  z.object({ ...commandBase, kind: z.literal("continue-queue") }).strict(),
  z.object({ ...commandBase, kind: z.literal("interrupt"), runId: id }).strict(),
  /** Stops one running background task, or every live background task in the thread when `taskId` is omitted. */
  z.object({ ...commandBase, kind: z.literal("stop-background-task"), taskId: id.optional() }).strict(),
  z.object({ ...commandBase, kind: z.literal("reconcile"), runId: id }).strict(),
  z.object({ ...commandBase, kind: z.literal("respond"), requestId: id, response: requestResponseSchema }).strict(),
  z.object({ ...commandBase, kind: z.literal("archive") }).strict(),
  z.object({ ...commandBase, kind: z.literal("unarchive") }).strict(),
  /** Retitles a thread, settled or not. */
  z.object({ ...commandBase, kind: z.literal("rename"), title: z.string().trim().min(1).max(200) }).strict(),
  /** Switches a thread between read-only and writable workspace access when it is idle. */
  z.object({ ...commandBase, kind: z.literal("set-access"), access: z.enum(["read", "write"]) }).strict(),
  /** Updates the additional directory roots attached to a thread alongside its primary workspace. */
  z.object({ ...commandBase, kind: z.literal("set-additional-directories"), additionalDirectories: additionalDirectoriesSchema }).strict(),
  /** Chooses where a direct chat starts new tasks. */
  z.object({ ...commandBase, kind: z.literal("set-direct-workspace"), workspaceId: id }).strict(),
  /** Settles a direct chat and retires it, so the bot's next message starts a fresh chat; refused while it has active or queued work. */
  z.object({ ...commandBase, kind: z.literal("reset-direct") }).strict(),
  /** Pins or unpins one of the thread's messages, settled or not. */
  z.object({ ...commandBase, kind: z.literal("set-message-pin"), itemId: id, pinned: z.boolean() }).strict(),
  /** Restores the files a reviewed turn changed to their pre-turn bytes; the transcript is kept. */
  z.object({ ...commandBase, kind: z.literal("undo-turn"), runId: id, mode: turnUndoModeSchema }).strict(),
  /** Forks an existing thread from a specific message into a new conversation in the same workspace. */
  z.object({ ...commandBase, kind: z.literal("fork"), sourceConversationId: id, itemId: id }).strict()
]);
export const commandReceiptSchema = z.object({
  commandId: id,
  conversationId: id,
  cursor: z.number().int().nonnegative(),
  acceptedAt: time
}).strict();
export const eventPayloadSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("conversation"), conversation: conversationSchema }).strict(),
  z.object({ kind: z.literal("run"), run: runSchema }).strict(),
  z.object({ kind: z.literal("remove-run"), runId: id }).strict(),
  z.object({ kind: z.literal("item"), item: timelineItemSchema }).strict(),
  z.object({ kind: z.literal("request"), request: requestSchema }).strict(),
  z.object({ kind: z.literal("background-tasks"), tasks: z.array(backgroundTaskSchema) }).strict()
]);
export const conversationEventSchema = z.object({
  schemaVersion: z.literal(1), id, conversationId: id,
  cursor: z.number().int().positive(), at: time, payload: eventPayloadSchema
}).strict();
