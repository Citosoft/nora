import type { z } from "zod";
import type {
  acceptInviteRequestSchema,
  acceptInviteResponseSchema,
  createInviteRequestSchema,
  createInviteResponseSchema,
  createOrgRequestSchema,
  createOrgResponseSchema,
  deleteOrgResponseSchema,
  inviteLinkSchema,
  inviteSchema,
  invitePreviewSchema,
  listInvitesResponseSchema,
  listOrgsResponseSchema,
  orgDetailSchema,
  orgDiscoverySchema,
  orgMemberSchema,
  orgSchema,
  orgSummarySchema,
  renameOrgRequestSchema,
  renameOrgResponseSchema,
  updateMemberRequestSchema,
  updateMemberResponseSchema
} from "@shared/org-server/organizations";

export type OrgDiscovery = z.infer<typeof orgDiscoverySchema>;
export type OrgSummary = z.infer<typeof orgSummarySchema>;
export type ListOrgsResponse = z.infer<typeof listOrgsResponseSchema>;
export type OrgMember = z.infer<typeof orgMemberSchema>;
export type Org = z.infer<typeof orgSchema>;
export type OrgDetail = z.infer<typeof orgDetailSchema>;
export type CreateOrgRequest = z.infer<typeof createOrgRequestSchema>;
export type RenameOrgRequest = z.infer<typeof renameOrgRequestSchema>;
export type UpdateMemberRequest = z.infer<typeof updateMemberRequestSchema>;
export type Invite = z.infer<typeof inviteSchema>;
export type ListInvitesResponse = z.infer<typeof listInvitesResponseSchema>;
export type CreateInviteRequest = z.infer<typeof createInviteRequestSchema>;
export type CreateInviteResponse = z.infer<typeof createInviteResponseSchema>;
export type AcceptInviteRequest = z.infer<typeof acceptInviteRequestSchema>;
export type AcceptInviteResponse = z.infer<typeof acceptInviteResponseSchema>;
export type InvitePreview = z.infer<typeof invitePreviewSchema>;
export type InviteLink = z.infer<typeof inviteLinkSchema>;
export type CreateOrgResponse = z.infer<typeof createOrgResponseSchema>;
export type RenameOrgResponse = z.infer<typeof renameOrgResponseSchema>;
export type DeleteOrgResponse = z.infer<typeof deleteOrgResponseSchema>;
export type UpdateMemberResponse = z.infer<typeof updateMemberResponseSchema>;
