import { COMPOSER_ATTACHMENT_MAX_COUNT, composerAttachmentSchema } from "@shared/composerAttachments";
import { z } from "zod";
import { createConversationCommandSchema, submitConversationCommandSchema, providerBindingSchema, conversationSourceSchema } from "@shared/conversations/contracts";
import { roleSelectionSchema } from "@shared/personalization/contracts";
import { botIdSchema, groupRequestSchema } from "@shared/bots/contracts";
import { threadReferenceSchema, THREAD_REFERENCE_LIMIT } from "@shared/conversations/references";
import { additionalDirectoriesSchema } from "@shared/conversations/additionalDirectories";

const id = z.string().min(1).max(512);
export const nativeDraftIntentSchema = z.object({ create: createConversationCommandSchema.nullable(), submit: submitConversationCommandSchema }).strict()
  .refine((value) => !value.create || value.create.conversationId === value.submit.conversationId, "Instruction identity does not match its thread");
export const threadTargetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draft") }).strict(),
  z.object({ kind: z.literal("thread"), conversationId: id }).strict()
]);
const threadDocumentObjectSchema = z.object({
  id, workspaceId: id, source: conversationSourceSchema.optional(), target: threadTargetSchema, role: roleSelectionSchema.nullable(),
  /** The workspace checkout (e.g. a worktree) a new thread runs in; absent means the workspace's primary checkout. */
  checkoutId: id.optional(),
  /** Additional absolute directory roots attached to a draft before the thread is created. */
  additionalDirectories: additionalDirectoriesSchema.optional(),
  /** The bot a new direct chat is with; a draft is either a direct chat, a group or a Nora thread. */
  direct: z.object({ botId: botIdSchema }).strict().optional(),
  /** Members of a new group chat. */
  group: groupRequestSchema.optional(),
  threadReferences: z.array(threadReferenceSchema).max(THREAD_REFERENCE_LIMIT).optional(),
  attachments: z.array(composerAttachmentSchema).max(COMPOSER_ATTACHMENT_MAX_COUNT).optional(),
  text: z.string().max(2_000_000), provider: providerBindingSchema.nullable(),
  pending: nativeDraftIntentSchema.nullable(), updatedAt: z.string().datetime()
}).strict();
/**
 * Layouts saved before direct chats carry `botId` on drafts that would have started a full bot thread. Dropping it turns such a draft
 * into a Nora draft instead of failing the whole saved layout.
 */
export const threadDocumentSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object" || !("botId" in value)) return value;
  const { botId: _legacyBotId, ...rest } = value;
  return rest;
}, threadDocumentObjectSchema);
export const threadLayoutSchema = z.object({ version: z.literal(1), environmentId: id,
  focusedWorkspaceId: id.nullable(), activeId: id.nullable(), documents: z.array(threadDocumentSchema).max(500),
  openIds: z.array(id).max(500), pinnedThreadIds: z.array(id).max(10_000),
  /** What each workspace had on screen when it was last left; null is its home. Entries may outlive their document. */
  lastViewedIds: z.record(id, id.nullable()).optional()
}).strict().superRefine((layout, context) => {
  const documents = new Map(layout.documents.map((document) => [document.id, document]));
  const threadIds = layout.documents.flatMap((document) => document.target.kind === "thread" ? [document.target.conversationId]
    : document.pending ? [document.pending.submit.conversationId] : []);
  if (documents.size !== layout.documents.length || new Set(layout.openIds).size !== layout.openIds.length
    || new Set(threadIds).size !== threadIds.length
    || new Set(layout.pinnedThreadIds).size !== layout.pinnedThreadIds.length || layout.openIds.some((key) => !documents.has(key))
    || (layout.activeId && (!layout.openIds.includes(layout.activeId) || documents.get(layout.activeId)?.workspaceId !== layout.focusedWorkspaceId))) {
    context.addIssue({ code: "custom", message: "Thread view references are inconsistent" });
  }
  for (const document of layout.documents) {
    const references = document.threadReferences ?? [];
    if (references.some((reference) => reference.environmentId !== layout.environmentId
      || (document.target.kind === "thread" && reference.conversationId === document.target.conversationId))
      || new Set(references.map((reference) => reference.conversationId)).size !== references.length) {
      context.addIssue({ code: "custom", message: "Referenced chats do not belong to this draft's execution host" });
    }
    const intent = document.pending;
    if ((document.target.kind === "draft" && !document.role)
      || (intent && document.target.kind === "thread" && (intent.create || intent.submit.conversationId !== document.target.conversationId))
      // A direct chat is stored in its home workspace (Personal for a global bot), whichever workspace it was started from.
      || (intent && document.target.kind === "draft" && (!intent.create || (!document.direct && intent.create.workspace.projectId !== document.workspaceId)
        || intent.create.workspace.environmentId !== layout.environmentId))) {
      context.addIssue({ code: "custom", message: "Pending instruction does not belong to its saved draft" });
    }
  }
});
