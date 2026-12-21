import { botAvatarSchema } from "@shared/bots/contracts";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { noraUserIdSchema } from "@shared/org-server/serverTokens";
import { sharedThreadAuthorKindSchema, sharedThreadParticipantRoleSchema, sharedThreadStatusSchema } from "@shared/org-server/threads";
import type {
  AddSharedThreadParticipantsRequest,
  CreateSharedThreadRequestParsed,
  DeleteSharedThreadResponse,
  MarkSharedThreadReadResponse,
  PostSharedThreadMessagesRequestParsed,
  SharedThreadDetailResponse,
  SharedThreadMessage,
  SharedThreadMessageInputParsed,
  SharedThreadParticipant,
  SharedThreadSummary
} from "@shared/types/org-server/threads.types";
import { z } from "zod";
import { nowIso, type OrgContext } from "./context";
import { requireMember } from "./members";
import { OrgFailure } from "./orgFailure";
import { integer, jsonColumn, nullableText, text } from "./rows";
import type { Actor, SqlRow } from "../types/core.types";

const mentionsListSchema = z.array(noraUserIdSchema);
const PREVIEW_MAX_CHARS = 240;

export function listSharedThreads(context: OrgContext, actor: Actor): { threads: SharedThreadSummary[] } {
  requireMember(context, actor);
  const rows = context.db.all(
    `SELECT t.id, t.title, t.owner_id, t.bot_name, t.bot_avatar_json, t.status, t.latest_seq, t.created_at, t.updated_at,
            p.last_read_seq
       FROM shared_threads t
       JOIN shared_thread_participants p ON p.thread_id = t.id AND p.user_id = ?
      ORDER BY t.updated_at DESC
      LIMIT ?`,
    actor.userId,
    ORG_LIMITS.sharedThreadPageMaxSize
  );
  return { threads: rows.map((row) => hydrateThreadSummary(context, row, actor.userId)) };
}

export function createSharedThread(context: OrgContext, actor: Actor, input: CreateSharedThreadRequestParsed): SharedThreadDetailResponse {
  requireMember(context, actor);
  const countRow = context.db.all("SELECT COUNT(*) AS total FROM shared_threads")[0];
  if (countRow && integer(countRow, "total") >= ORG_LIMITS.sharedThreadsPerOrg) {
    throw new OrgFailure("quota", "This organisation has reached its shared thread limit.");
  }

  const now = nowIso(context);
  const threadId = context.ids.next("thr");
  const botAvatarJson = input.botAvatar ? JSON.stringify(input.botAvatar) : null;

  context.db.run(
    `INSERT INTO shared_threads (id, title, owner_id, bot_name, bot_avatar_json, status, latest_seq, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'active', 0, ?, ?)`,
    threadId,
    input.title,
    actor.userId,
    input.botName ?? null,
    botAvatarJson,
    now,
    now
  );

  // Add owner first, then any requested org members.
  const invited = new Set<string>(input.participantUserIds.filter((id) => id !== actor.userId));
  for (const msg of input.initialMessages) {
    for (const mentioned of msg.mentions) {
      if (mentioned !== actor.userId) invited.add(mentioned);
    }
  }
  if (invited.size + 1 > ORG_LIMITS.sharedThreadParticipantsMax) {
    throw new OrgFailure("invalid", "Too many thread participants.");
  }
  assertOrgMembers(context, [...invited]);

  context.db.run(
    `INSERT INTO shared_thread_participants (thread_id, user_id, role, added_by, added_at, last_read_seq)
     VALUES (?, ?, 'owner', ?, ?, 0)`,
    threadId, actor.userId, actor.userId, now
  );
  for (const userId of invited) {
    context.db.run(
      `INSERT INTO shared_thread_participants (thread_id, user_id, role, added_by, added_at, last_read_seq)
       VALUES (?, ?, 'participant', ?, ?, 0)`,
      threadId, userId, actor.userId, now
    );
  }

  const { messages, latestSeq, mentionedUserIds } = appendMessagesInternal(context, actor, threadId, actor.userId, input.initialMessages, now);
  // Owner has read everything they just uploaded.
  if (latestSeq > 0) {
    context.db.run(
      "UPDATE shared_thread_participants SET last_read_seq = ? WHERE thread_id = ? AND user_id = ?",
      latestSeq, threadId, actor.userId
    );
  }

  emitThreadUpdate(context, threadId, latestSeq, mentionedUserIds, false);
  return { thread: loadThreadSummaryForActor(context, threadId, actor.userId), messages };
}

export function getSharedThread(context: OrgContext, actor: Actor, threadId: string, afterSeq?: number): SharedThreadDetailResponse {
  requireMember(context, actor);
  requireParticipant(context, threadId, actor.userId);
  const since = afterSeq ?? 0;
  const rows = context.db.all(
    `SELECT seq, client_msg_id, author_kind, author_user_id, author_name, bot_avatar_json, body, mentions_json, created_at
       FROM shared_thread_messages
      WHERE thread_id = ? AND seq > ?
      ORDER BY seq ASC
      LIMIT ?`,
    threadId,
    since,
    ORG_LIMITS.sharedThreadPageMaxSize
  );
  return {
    thread: loadThreadSummaryForActor(context, threadId, actor.userId),
    messages: rows.map(parseMessageRow)
  };
}

export function postSharedThreadMessages(
  context: OrgContext,
  actor: Actor,
  threadId: string,
  input: PostSharedThreadMessagesRequestParsed
): SharedThreadDetailResponse {
  requireMember(context, actor);
  const threadRow = requireParticipant(context, threadId, actor.userId);
  const ownerId = text(threadRow, "owner_id");
  const isOwner = ownerId === actor.userId;

  // Only the thread owner can sync assistant turns; participants can only post human replies.
  if (!isOwner && input.messages.some((msg) => msg.authorKind === "assistant")) {
    throw new OrgFailure("forbidden", "Only the thread owner can sync assistant responses.");
  }

  const now = nowIso(context);
  // If the owner @mentions an org member not yet in the thread, auto-add them as a participant.
  if (isOwner) {
    const existing = new Set(participantUserIds(context, threadId));
    const toAdd = new Set<string>();
    for (const msg of input.messages) {
      for (const mentioned of msg.mentions) {
        if (!existing.has(mentioned)) toAdd.add(mentioned);
      }
    }
    if (toAdd.size > 0) {
      if (existing.size + toAdd.size > ORG_LIMITS.sharedThreadParticipantsMax) {
        throw new OrgFailure("invalid", "Too many thread participants.");
      }
      assertOrgMembers(context, [...toAdd]);
      for (const userId of toAdd) {
        context.db.run(
          `INSERT INTO shared_thread_participants (thread_id, user_id, role, added_by, added_at, last_read_seq)
           VALUES (?, ?, 'participant', ?, ?, 0)`,
          threadId, userId, actor.userId, now
        );
      }
    }
  }

  const { messages, latestSeq, mentionedUserIds } = appendMessagesInternal(context, actor, threadId, ownerId, input.messages, now);
  context.db.run(
    "UPDATE shared_thread_participants SET last_read_seq = MAX(last_read_seq, ?) WHERE thread_id = ? AND user_id = ?",
    latestSeq, threadId, actor.userId
  );

  emitThreadUpdate(context, threadId, latestSeq, mentionedUserIds, false);
  return { thread: loadThreadSummaryForActor(context, threadId, actor.userId), messages };
}

export function addSharedThreadParticipants(
  context: OrgContext,
  actor: Actor,
  threadId: string,
  input: AddSharedThreadParticipantsRequest
): { thread: SharedThreadSummary } {
  requireMember(context, actor);
  const threadRow = requireParticipant(context, threadId, actor.userId);
  if (text(threadRow, "owner_id") !== actor.userId) {
    throw new OrgFailure("forbidden", "Only the thread owner can add participants.");
  }

  const existing = new Set(participantUserIds(context, threadId));
  const toAdd = [...new Set(input.userIds)].filter((userId) => !existing.has(userId));
  if (existing.size + toAdd.length > ORG_LIMITS.sharedThreadParticipantsMax) {
    throw new OrgFailure("invalid", "Too many thread participants.");
  }
  assertOrgMembers(context, toAdd);

  const now = nowIso(context);
  for (const userId of toAdd) {
    context.db.run(
      `INSERT INTO shared_thread_participants (thread_id, user_id, role, added_by, added_at, last_read_seq)
       VALUES (?, ?, 'participant', ?, ?, 0)`,
      threadId, userId, actor.userId, now
    );
  }
  if (toAdd.length > 0) {
    context.db.run("UPDATE shared_threads SET updated_at = ? WHERE id = ?", now, threadId);
    emitThreadUpdate(context, threadId, integer(threadRow, "latest_seq"), toAdd, false);
  }
  return { thread: loadThreadSummaryForActor(context, threadId, actor.userId) };
}

export function removeSharedThreadParticipant(
  context: OrgContext,
  actor: Actor,
  threadId: string,
  targetUserId: string
): { thread: SharedThreadSummary } {
  requireMember(context, actor);
  const threadRow = requireParticipant(context, threadId, actor.userId);
  const ownerId = text(threadRow, "owner_id");
  if (targetUserId === ownerId) {
    throw new OrgFailure("invalid", "The thread owner cannot be removed; stop sharing instead.");
  }
  if (actor.userId !== ownerId && actor.userId !== targetUserId) {
    throw new OrgFailure("forbidden", "Only the thread owner can remove other participants.");
  }

  const recipientsBefore = participantUserIds(context, threadId);
  context.db.run("DELETE FROM shared_thread_participants WHERE thread_id = ? AND user_id = ?", threadId, targetUserId);
  const now = nowIso(context);
  context.db.run("UPDATE shared_threads SET updated_at = ? WHERE id = ?", now, threadId);
  emitThreadUpdateToRecipients(context, recipientsBefore, threadId, integer(threadRow, "latest_seq"), [], false);

  // If the caller just removed themselves, return a summary snapshot with the remaining participants.
  const summary = actor.userId === targetUserId
    ? hydrateThreadSummary(context, { ...threadRow, last_read_seq: integer(threadRow, "latest_seq") }, actor.userId)
    : loadThreadSummaryForActor(context, threadId, actor.userId);
  return { thread: summary };
}

export function markSharedThreadRead(
  context: OrgContext,
  actor: Actor,
  threadId: string,
  lastReadSeq: number
): MarkSharedThreadReadResponse {
  requireMember(context, actor);
  const threadRow = requireParticipant(context, threadId, actor.userId);
  const latestSeq = integer(threadRow, "latest_seq");
  const clamped = Math.min(lastReadSeq, latestSeq);
  context.db.run(
    "UPDATE shared_thread_participants SET last_read_seq = MAX(last_read_seq, ?) WHERE thread_id = ? AND user_id = ?",
    clamped, threadId, actor.userId
  );
  const updated = context.db.all(
    "SELECT last_read_seq FROM shared_thread_participants WHERE thread_id = ? AND user_id = ?",
    threadId, actor.userId
  )[0];
  return { threadId, lastReadSeq: updated ? integer(updated, "last_read_seq") : clamped };
}

export function deleteSharedThread(context: OrgContext, actor: Actor, threadId: string): DeleteSharedThreadResponse {
  requireMember(context, actor);
  const threadRow = requireParticipant(context, threadId, actor.userId);
  if (text(threadRow, "owner_id") !== actor.userId) {
    throw new OrgFailure("forbidden", "Only the thread owner can stop sharing this thread.");
  }
  const recipients = participantUserIds(context, threadId);
  const latestSeq = integer(threadRow, "latest_seq");
  context.db.run("DELETE FROM shared_thread_messages WHERE thread_id = ?", threadId);
  context.db.run("DELETE FROM shared_thread_participants WHERE thread_id = ?", threadId);
  context.db.run("DELETE FROM shared_threads WHERE id = ?", threadId);
  emitThreadUpdateToRecipients(context, recipients, threadId, latestSeq, [], true);
  return { deleted: true, threadId };
}

function appendMessagesInternal(
  context: OrgContext,
  actor: Actor,
  threadId: string,
  _ownerId: string,
  inputs: readonly SharedThreadMessageInputParsed[],
  now: string
): { messages: SharedThreadMessage[]; latestSeq: number; mentionedUserIds: string[] } {
  const row = context.db.all("SELECT latest_seq FROM shared_threads WHERE id = ?", threadId)[0];
  let seq = row ? integer(row, "latest_seq") : 0;
  const fallbackName = actorDisplayName(context, actor);
  const inserted: SharedThreadMessage[] = [];
  const mentioned = new Set<string>();

  for (const item of inputs) {
    const existing = context.db.all(
      `SELECT seq, client_msg_id, author_kind, author_user_id, author_name, bot_avatar_json, body, mentions_json, created_at
         FROM shared_thread_messages
        WHERE thread_id = ? AND client_msg_id = ?`,
      threadId, item.clientMsgId
    )[0];
    if (existing) {
      inserted.push(parseMessageRow(existing));
      continue;
    }

    seq += 1;
    const authorUserId = item.authorKind === "user" ? actor.userId : null;
    const authorName = item.authorKind === "assistant"
      ? (item.authorName ?? "Nora")
      : (item.authorName ?? fallbackName);
    const botAvatarJson = item.authorKind === "assistant" && item.botAvatar ? JSON.stringify(item.botAvatar) : null;
    const uniqueMentions = [...new Set(item.mentions)];
    for (const userId of uniqueMentions) mentioned.add(userId);

    context.db.run(
      `INSERT INTO shared_thread_messages
         (thread_id, seq, client_msg_id, author_kind, author_user_id, author_name, bot_avatar_json, body, mentions_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      threadId,
      seq,
      item.clientMsgId,
      item.authorKind,
      authorUserId,
      authorName,
      botAvatarJson,
      item.body,
      JSON.stringify(uniqueMentions),
      now
    );

    inserted.push({
      seq,
      clientMsgId: item.clientMsgId,
      authorKind: item.authorKind,
      authorUserId,
      authorName,
      botAvatar: item.authorKind === "assistant" ? (item.botAvatar ?? null) : null,
      body: item.body,
      mentions: uniqueMentions,
      createdAt: now
    });
  }

  if (inputs.length > 0) {
    context.db.run(
      "UPDATE shared_threads SET latest_seq = ?, updated_at = ? WHERE id = ?",
      seq, now, threadId
    );
  }
  return { messages: inserted, latestSeq: seq, mentionedUserIds: [...mentioned] };
}

function requireParticipant(context: OrgContext, threadId: string, userId: string): SqlRow {
  const row = context.db.all(
    `SELECT t.id, t.title, t.owner_id, t.bot_name, t.bot_avatar_json, t.status, t.latest_seq, t.created_at, t.updated_at,
            p.last_read_seq
       FROM shared_threads t
       JOIN shared_thread_participants p ON p.thread_id = t.id AND p.user_id = ?
      WHERE t.id = ?`,
    userId,
    threadId
  )[0];
  if (!row) throw new OrgFailure("not-found", "Shared thread not found.");
  return row;
}

function loadThreadSummaryForActor(context: OrgContext, threadId: string, userId: string): SharedThreadSummary {
  return hydrateThreadSummary(context, requireParticipant(context, threadId, userId), userId);
}

function hydrateThreadSummary(context: OrgContext, row: SqlRow, viewerUserId: string): SharedThreadSummary {
  const threadId = text(row, "id");
  const latestSeq = integer(row, "latest_seq");
  const lastReadSeq = integer(row, "last_read_seq");
  const botAvatarRaw = nullableText(row, "bot_avatar_json");
  const botAvatar = botAvatarRaw ? parseBotAvatarJson(botAvatarRaw) : null;
  const statusParsed = sharedThreadStatusSchema.safeParse(text(row, "status"));
  if (!statusParsed.success) throw new OrgFailure("internal", "Unexpected shared thread status.");

  const participants = loadParticipants(context, threadId);
  const latestMsg = context.db.all(
    `SELECT author_name, body FROM shared_thread_messages WHERE thread_id = ? ORDER BY seq DESC LIMIT 1`,
    threadId
  )[0];
  const unreadRows = lastReadSeq < latestSeq
    ? context.db.all(
        `SELECT author_user_id, mentions_json FROM shared_thread_messages WHERE thread_id = ? AND seq > ?`,
        threadId, lastReadSeq
      )
    : [];
  let unreadCount = 0;
  let hasUnreadMention = false;
  for (const unread of unreadRows) {
    if (nullableText(unread, "author_user_id") === viewerUserId) continue;
    unreadCount += 1;
    const mentions = jsonColumn(unread, "mentions_json", mentionsListSchema);
    if (mentions.includes(viewerUserId)) hasUnreadMention = true;
  }

  return {
    id: threadId,
    title: text(row, "title"),
    ownerId: text(row, "owner_id"),
    botName: nullableText(row, "bot_name"),
    botAvatar,
    status: statusParsed.data,
    latestSeq,
    lastReadSeq,
    unreadCount,
    hasUnreadMention,
    latestMessagePreview: latestMsg ? trimPreview(text(latestMsg, "body")) : null,
    latestMessageAuthorName: latestMsg ? text(latestMsg, "author_name") : null,
    participants,
    createdAt: text(row, "created_at"),
    updatedAt: text(row, "updated_at")
  };
}

function loadParticipants(context: OrgContext, threadId: string): SharedThreadParticipant[] {
  const rows = context.db.all(
    `SELECT p.user_id, p.role, p.added_by, p.added_at, p.last_read_seq, m.name, m.email
       FROM shared_thread_participants p
       LEFT JOIN members m ON m.user_id = p.user_id
      WHERE p.thread_id = ?
      ORDER BY CASE p.role WHEN 'owner' THEN 0 ELSE 1 END, p.added_at ASC`,
    threadId
  );
  return rows.map((row) => {
    const roleParsed = sharedThreadParticipantRoleSchema.safeParse(text(row, "role"));
    if (!roleParsed.success) throw new OrgFailure("internal", "Unexpected participant role.");
    return {
      userId: text(row, "user_id"),
      name: nullableText(row, "name"),
      email: nullableText(row, "email"),
      role: roleParsed.data,
      addedBy: text(row, "added_by"),
      addedAt: text(row, "added_at"),
      lastReadSeq: integer(row, "last_read_seq")
    };
  });
}

function parseMessageRow(row: SqlRow): SharedThreadMessage {
  const authorKindParsed = sharedThreadAuthorKindSchema.safeParse(text(row, "author_kind"));
  if (!authorKindParsed.success) throw new OrgFailure("internal", "Unexpected message author kind.");
  const botAvatarRaw = nullableText(row, "bot_avatar_json");
  return {
    seq: integer(row, "seq"),
    clientMsgId: text(row, "client_msg_id"),
    authorKind: authorKindParsed.data,
    authorUserId: nullableText(row, "author_user_id"),
    authorName: text(row, "author_name"),
    botAvatar: botAvatarRaw ? parseBotAvatarJson(botAvatarRaw) : null,
    body: text(row, "body"),
    mentions: jsonColumn(row, "mentions_json", mentionsListSchema),
    createdAt: text(row, "created_at")
  };
}

function parseBotAvatarJson(raw: string) {
  try {
    const parsed = botAvatarSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function participantUserIds(context: OrgContext, threadId: string): string[] {
  return context.db.all(
    "SELECT user_id FROM shared_thread_participants WHERE thread_id = ?",
    threadId
  ).map((row) => text(row, "user_id"));
}

function assertOrgMembers(context: OrgContext, userIds: readonly string[]): void {
  for (const userId of userIds) {
    const row = context.db.all("SELECT user_id FROM members WHERE user_id = ?", userId)[0];
    if (!row) throw new OrgFailure("invalid", "Invited participants must be members of this organisation.");
  }
}

function actorDisplayName(context: OrgContext, actor: Actor): string {
  const row = context.db.all("SELECT name, email FROM members WHERE user_id = ?", actor.userId)[0];
  const memberName = row ? nullableText(row, "name") : null;
  const memberEmail = row ? nullableText(row, "email") : null;
  return actor.name?.trim() || memberName?.trim() || actor.email?.trim() || memberEmail?.trim() || actor.userId;
}

function trimPreview(body: string): string {
  const compact = body.replace(/\s+/g, " ").trim();
  return compact.length <= PREVIEW_MAX_CHARS ? compact : `${compact.slice(0, PREVIEW_MAX_CHARS - 1)}…`;
}

function emitThreadUpdate(
  context: OrgContext,
  threadId: string,
  latestSeq: number,
  mentionedUserIds: readonly string[],
  deleted: boolean
): void {
  emitThreadUpdateToRecipients(context, participantUserIds(context, threadId), threadId, latestSeq, mentionedUserIds, deleted);
}

function emitThreadUpdateToRecipients(
  context: OrgContext,
  recipientUserIds: readonly string[],
  threadId: string,
  latestSeq: number,
  mentionedUserIds: readonly string[],
  deleted: boolean
): void {
  context.effects.threadEvents.push({
    recipientUserIds,
    event: {
      type: "thread-updated",
      threadId,
      latestSeq,
      mentionedUserIds: [...mentionedUserIds],
      ...(deleted ? { deleted: true } : {})
    }
  });
}
