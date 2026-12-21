import { z } from "zod";
import { botAvatarSchema } from "@shared/bots/contracts";
import { ORG_LIMITS } from "./constants";
import { noraUserIdSchema } from "./serverTokens";

/**
 * Shared threads: opt-in, participant-scoped threads synced to an org server so teammates can view
 * conversation history and post human replies. Model execution stays on the thread owner's desktop.
 */
export const sharedThreadIdSchema = z.string().regex(/^thr_[a-zA-Z0-9_-]{8,64}$/);
export const sharedThreadParticipantRoleSchema = z.enum(["owner", "participant"]);
export const sharedThreadStatusSchema = z.enum(["active", "archived"]);
export const sharedThreadAuthorKindSchema = z.enum(["user", "assistant"]);

const trimmedText = (max: number) => z.string().trim().min(1).max(max);

export const sharedThreadClientMsgIdSchema = z.string().regex(/^[A-Za-z0-9._:-]{4,128}$/);

export const sharedThreadParticipantSchema = z.object({
  userId: noraUserIdSchema,
  name: z.string().nullable(),
  email: z.string().nullable(),
  role: sharedThreadParticipantRoleSchema,
  addedBy: noraUserIdSchema,
  addedAt: z.string().datetime(),
  lastReadSeq: z.number().int().nonnegative()
}).strict();

export const sharedThreadMessageInputSchema = z.object({
  /** Stable per-message ID chosen by the sender for idempotent retries. */
  clientMsgId: sharedThreadClientMsgIdSchema,
  authorKind: sharedThreadAuthorKindSchema,
  /** Optional display name override (e.g. bot name for assistant turns); defaults to the caller's name for users. */
  authorName: trimmedText(ORG_LIMITS.sharedThreadAuthorNameMaxLength).optional(),
  botAvatar: botAvatarSchema.nullable().optional(),
  body: z.string().trim().min(1).max(ORG_LIMITS.sharedThreadMessageBodyMaxLength),
  mentions: z.array(noraUserIdSchema).max(ORG_LIMITS.sharedThreadParticipantsMax).default([])
}).strict();

export const sharedThreadMessageSchema = z.object({
  seq: z.number().int().positive(),
  clientMsgId: sharedThreadClientMsgIdSchema,
  authorKind: sharedThreadAuthorKindSchema,
  authorUserId: noraUserIdSchema.nullable(),
  authorName: z.string().min(1),
  botAvatar: botAvatarSchema.nullable(),
  body: z.string().min(1),
  mentions: z.array(noraUserIdSchema),
  createdAt: z.string().datetime()
}).strict();

export const sharedThreadSummarySchema = z.object({
  id: sharedThreadIdSchema,
  title: z.string().min(1),
  ownerId: noraUserIdSchema,
  botName: z.string().nullable(),
  botAvatar: botAvatarSchema.nullable(),
  status: sharedThreadStatusSchema,
  latestSeq: z.number().int().nonnegative(),
  lastReadSeq: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative(),
  hasUnreadMention: z.boolean(),
  latestMessagePreview: z.string().nullable(),
  latestMessageAuthorName: z.string().nullable(),
  participants: z.array(sharedThreadParticipantSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
}).strict();

export const createSharedThreadRequestSchema = z.object({
  title: trimmedText(ORG_LIMITS.sharedThreadTitleMaxLength),
  botName: trimmedText(ORG_LIMITS.sharedThreadBotNameMaxLength).nullable().optional(),
  botAvatar: botAvatarSchema.nullable().optional(),
  participantUserIds: z.array(noraUserIdSchema).max(ORG_LIMITS.sharedThreadParticipantsMax).default([]),
  initialMessages: z.array(sharedThreadMessageInputSchema).max(ORG_LIMITS.sharedThreadBatchMaxMessages).default([])
}).strict();

export const listSharedThreadsResponseSchema = z.object({
  threads: z.array(sharedThreadSummarySchema)
}).strict();

export const sharedThreadDetailResponseSchema = z.object({
  thread: sharedThreadSummarySchema,
  messages: z.array(sharedThreadMessageSchema)
}).strict();

export const postSharedThreadMessagesRequestSchema = z.object({
  messages: z.array(sharedThreadMessageInputSchema).min(1).max(ORG_LIMITS.sharedThreadBatchMaxMessages)
}).strict();

export const postSharedThreadMessagesResponseSchema = z.object({
  thread: sharedThreadSummarySchema,
  messages: z.array(sharedThreadMessageSchema)
}).strict();

export const addSharedThreadParticipantsRequestSchema = z.object({
  userIds: z.array(noraUserIdSchema).min(1).max(ORG_LIMITS.sharedThreadParticipantsMax)
}).strict();

export const sharedThreadParticipantsResponseSchema = z.object({
  thread: sharedThreadSummarySchema
}).strict();

export const markSharedThreadReadRequestSchema = z.object({
  lastReadSeq: z.number().int().nonnegative()
}).strict();

export const markSharedThreadReadResponseSchema = z.object({
  threadId: sharedThreadIdSchema,
  lastReadSeq: z.number().int().nonnegative()
}).strict();

export const deleteSharedThreadResponseSchema = z.object({
  deleted: z.literal(true),
  threadId: sharedThreadIdSchema
}).strict();

/** Local desktop persistence linking a local conversation to a shared org thread. */
export const sharedThreadLinkSchema = z.object({
  conversationId: z.string().min(1).max(256),
  server: z.string().url(),
  orgId: z.string().regex(/^org_[a-zA-Z0-9_-]{8,64}$/),
  threadId: sharedThreadIdSchema,
  lastSyncedSeq: z.number().int().nonnegative(),
  lastModelFedSeq: z.number().int().nonnegative()
}).strict();

/** Prefix used when folding un-fed team discussion messages into the owner's next model prompt. */
export const SHARED_THREAD_DISCUSSION_HEADER = "[Team discussion in this thread — please continue with this context]";

/**
 * Strips the synthetic team-discussion wrapper before mirroring a local user turn back to the shared
 * thread (teammates already see those messages individually). Returns null when there is no extra
 * owner follow-up text to mirror.
 */
export function stripSharedThreadDiscussionPrompt(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed.startsWith(SHARED_THREAD_DISCUSSION_HEADER)) return trimmed || null;
  const separator = trimmed.indexOf("\n\n");
  if (separator === -1) return null;
  const followUp = trimmed.slice(separator + 2).trim();
  return followUp || null;
}
