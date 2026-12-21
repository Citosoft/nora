import type { z } from "zod";
import type {
  addSharedThreadParticipantsRequestSchema,
  createSharedThreadRequestSchema,
  deleteSharedThreadResponseSchema,
  listSharedThreadsResponseSchema,
  markSharedThreadReadRequestSchema,
  markSharedThreadReadResponseSchema,
  postSharedThreadMessagesRequestSchema,
  postSharedThreadMessagesResponseSchema,
  sharedThreadAuthorKindSchema,
  sharedThreadDetailResponseSchema,
  sharedThreadLinkSchema,
  sharedThreadMessageInputSchema,
  sharedThreadMessageSchema,
  sharedThreadParticipantRoleSchema,
  sharedThreadParticipantSchema,
  sharedThreadParticipantsResponseSchema,
  sharedThreadStatusSchema,
  sharedThreadSummarySchema
} from "@shared/org-server/threads";

export type SharedThreadParticipantRole = z.infer<typeof sharedThreadParticipantRoleSchema>;
export type SharedThreadStatus = z.infer<typeof sharedThreadStatusSchema>;
export type SharedThreadAuthorKind = z.infer<typeof sharedThreadAuthorKindSchema>;
export type SharedThreadParticipant = z.infer<typeof sharedThreadParticipantSchema>;
export type SharedThreadMessageInput = z.input<typeof sharedThreadMessageInputSchema>;
export type SharedThreadMessageInputParsed = z.infer<typeof sharedThreadMessageInputSchema>;
export type SharedThreadMessage = z.infer<typeof sharedThreadMessageSchema>;
export type SharedThreadSummary = z.infer<typeof sharedThreadSummarySchema>;
export type CreateSharedThreadRequest = z.input<typeof createSharedThreadRequestSchema>;
export type CreateSharedThreadRequestParsed = z.infer<typeof createSharedThreadRequestSchema>;
export type ListSharedThreadsResponse = z.infer<typeof listSharedThreadsResponseSchema>;
export type SharedThreadDetailResponse = z.infer<typeof sharedThreadDetailResponseSchema>;
export type PostSharedThreadMessagesRequest = z.input<typeof postSharedThreadMessagesRequestSchema>;
export type PostSharedThreadMessagesRequestParsed = z.infer<typeof postSharedThreadMessagesRequestSchema>;
export type PostSharedThreadMessagesResponse = z.infer<typeof postSharedThreadMessagesResponseSchema>;
export type AddSharedThreadParticipantsRequest = z.infer<typeof addSharedThreadParticipantsRequestSchema>;
export type SharedThreadParticipantsResponse = z.infer<typeof sharedThreadParticipantsResponseSchema>;
export type MarkSharedThreadReadRequest = z.infer<typeof markSharedThreadReadRequestSchema>;
export type MarkSharedThreadReadResponse = z.infer<typeof markSharedThreadReadResponseSchema>;
export type DeleteSharedThreadResponse = z.infer<typeof deleteSharedThreadResponseSchema>;
export type SharedThreadLink = z.infer<typeof sharedThreadLinkSchema>;
